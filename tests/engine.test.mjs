import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { parseIntakeLine, evaluateLine, pensFor, minimumWeeksToReach, planTitration } = require("../dist/index.js");

const molecules = JSON.parse(readFileSync("data/titration.json", "utf8")).molecules;
const catalogue = JSON.parse(readFileSync("data/catalogue.json", "utf8")).rows;
const ctx = { molecules, catalogue };
const mol = (id) => molecules.find((m) => m.id === id);

test("dataset: six molecules, every step has a presentation, every molecule carries a label quote", () => {
  assert.equal(molecules.length, 6);
  for (const m of molecules) {
    assert.ok(m.steps.length >= 3, `${m.id} has steps`);
    for (const s of m.steps) {
      assert.ok(m.presentations.some((p) => p.strengthMg === s.strengthMg), `${m.id} has a presentation for ${s.strengthMg}`);
    }
    assert.ok(m.label.scheduleQuote.length > 40, `${m.id} carries the label dosing quote`);
    assert.ok(m.storage.storageQuote.length > 20, `${m.id} carries the label storage quote`);
    assert.equal(m.storage.coldChain, true);
  }
});

test("dataset: the catalogue snapshot is the real storefront capture, with prices and stock flags", () => {
  assert.ok(catalogue.length >= 30);
  assert.ok(catalogue.some((c) => c.moleculeId === "tirzepatide-mounjaro"));
  for (const c of catalogue) {
    assert.ok(c.priceInr > 0);
    assert.ok(c.mrpInr >= c.priceInr);
    assert.equal(typeof c.inStock, "boolean");
    assert.ok(c.source.includes("mrmed.in"));
  }
});

test("parse: brand, target strength and weeks", () => {
  const p = parseIntakeLine("Mounjaro to 10mg, 16 weeks", molecules);
  assert.equal(p.moleculeId, "tirzepatide-mounjaro");
  assert.equal(p.targetMg, 10);
  assert.equal(p.weeks, 16);
  assert.deepEqual(p.issues, []);
});

test("parse: fixed strength is read as a flat order, not a target", () => {
  const p = parseIntakeLine("Ozempic 0.5mg, 8 weeks", molecules);
  assert.equal(p.startMg, 0.5);
  assert.equal(p.targetMg, null);
});

test("parse: weeks written as a word", () => {
  assert.equal(parseIntakeLine("Wegovy to 1.7mg, sixteen weeks", molecules).weeks, 16);
});

test("parse: pen counts", () => {
  const p = parseIntakeLine("Mounjaro 2.5mg x 3 pens", molecules);
  assert.equal(p.pens, 3);
  assert.equal(p.weeks, null);
});

test("parse: unknown drug is an issue, not a guess", () => {
  const p = parseIntakeLine("Humira 40mg, 12 weeks", molecules);
  assert.equal(p.moleculeId, null);
  assert.ok(p.issues.some((i) => i.includes("not recognised")));
});

test("parse: missing duration is an issue", () => {
  const p = parseIntakeLine("Mounjaro to 10mg", molecules);
  assert.ok(p.issues.some((i) => i.includes("duration")));
});

test("pens: a Mounjaro KwikPen holds four weekly doses", () => {
  assert.equal(pensFor(mol("tirzepatide-mounjaro"), 5, 12).pens, 3);
  assert.equal(pensFor(mol("tirzepatide-mounjaro"), 5, 4).pens, 1);
});

test("pens: single-dose pens are one dose each", () => {
  assert.equal(pensFor(mol("semaglutide-wegovy"), 0.5, 4).pens, 4);
});

test("pens: a daily pen is capped by its in-use window as well as its dose count", () => {
  // Victoza 0.6 mg: 30 doses per pen and a 30-day window, so 30 days is one pen.
  assert.equal(pensFor(mol("liraglutide-victoza"), 0.6, 30 / 7).pens, 1);
  // Victoza 1.8 mg: only 10 doses per pen, so the same month needs three pens.
  assert.equal(pensFor(mol("liraglutide-victoza"), 1.8, 30 / 7).pens, 3);
});

test("minimum weeks: full escalation ladders match the label step counts", () => {
  assert.equal(minimumWeeksToReach(mol("tirzepatide-mounjaro"), 2.5, 15), 21);
  assert.equal(minimumWeeksToReach(mol("semaglutide-wegovy"), 0.25, 2.4), 17);
  assert.equal(minimumWeeksToReach(mol("liraglutide-victoza"), 0.6, 1.8), 3);
});

test("plan: intermediate strengths get their label minimum, the target gets the remainder", () => {
  const rows = planTitration(mol("tirzepatide-mounjaro"), 2.5, 10, 16);
  assert.deepEqual(rows.map((r) => [r.strengthMg, r.weeks]), [[2.5, 4], [5, 4], [7.5, 4], [10, 4]]);
});

test("evaluate: a label-conformant titration dispatches with a plan and a price", () => {
  // Wegovy is the one ladder the captured storefront lists in full.
  const ev = evaluateLine("Wegovy to 1.7mg, 16 weeks", ctx);
  assert.equal(ev.decision, "dispatch");
  assert.deepEqual(ev.plan.map((p) => [p.strengthMg, p.weeks, p.pens]), [[0.25, 4, 4], [0.5, 4, 4], [1, 4, 4], [1.7, 4, 4]]);
  assert.ok(ev.totalInr > 0);
  assert.equal(ev.coldChain, true);
  assert.equal(ev.requiresPharmacist, false);
});

test("evaluate: a course shorter than the label allows is blocked, with the number that would work", () => {
  const ev = evaluateLine("Mounjaro to 15mg, 8 weeks", ctx);
  assert.equal(ev.decision, "block");
  assert.equal(ev.minimumWeeks, 21);
  assert.ok(ev.findings.some((f) => f.code === "infeasible-duration" && f.message.includes("21")));
  assert.equal(ev.requiresPharmacist, true);
});

test("evaluate: exactly the minimum is allowed, one week under is not", () => {
  assert.equal(evaluateLine("Wegovy to 2.4mg, 17 weeks", ctx).decision === "block", false);
  assert.equal(evaluateLine("Wegovy to 2.4mg, 16 weeks", ctx).decision, "block");
});

test("evaluate: a strength the label does not supply is blocked", () => {
  const ev = evaluateLine("Mounjaro to 7mg, 16 weeks", ctx);
  assert.equal(ev.decision, "block");
  assert.ok(ev.findings.some((f) => f.code === "strength-not-on-label"));
});

test("evaluate: an unknown drug routes to a human instead of guessing", () => {
  const ev = evaluateLine("Atorvastatin 10mg, 8 weeks", ctx);
  assert.equal(ev.decision, "clarify");
  assert.equal(ev.requiresPharmacist, true);
});

test("evaluate: a missing strength routes to a human", () => {
  assert.equal(evaluateLine("Mounjaro 12 weeks", ctx).decision, "clarify");
});

test("evaluate: a gap in the catalogue does not get filled by a different strength", () => {
  // The captured storefront does not list Mounjaro 5 mg.
  const ev = evaluateLine("Mounjaro to 5mg, 8 weeks", ctx);
  assert.equal(ev.decision, "substitute");
  assert.ok(ev.findings.some((f) => f.code === "not-stocked"));
  assert.ok(ev.findings.every((f) => !f.message.includes("substitute 5 mg")));
});

test("evaluate: every dispatchable order carries the cold-chain instruction and its label quote", () => {
  const ev = evaluateLine("Ozempic to 1mg, 12 weeks", ctx);
  const cold = ev.findings.find((f) => f.code === "cold-chain");
  assert.ok(cold);
  assert.ok(cold.message.includes("2 to 8"));
  assert.ok(cold.labelQuote && cold.labelQuote.includes("refrigerator"));
});

test("evaluate: a flat order below the label start strength is allowed but flagged", () => {
  const ev = evaluateLine("Wegovy 1.7mg, 8 weeks", ctx);
  assert.equal(ev.decision, "dispatch");
  assert.ok(ev.findings.some((f) => f.code === "starts-above-start"));
});

test("evaluate: pen-count orders are priced per pen", () => {
  const ev = evaluateLine("Mounjaro 2.5mg x 3 pens", ctx);
  assert.equal(ev.decision, "dispatch");
  assert.equal(ev.plan[0].pens, 3);
  assert.equal(ev.totalInr, ev.plan[0].unitPriceInr * 3);
});
