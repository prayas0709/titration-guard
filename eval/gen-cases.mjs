// Generates eval/cases.jsonl: intake lines with the decision and dispense plan each one should produce.
// Expected pen counts come from a day-by-day simulation written independently of the engine's
// closed-form arithmetic, so a mismatch is a real disagreement and not the same formula twice.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { simulatePens, simulatePlan } from "./simulate.mjs";

const titration = JSON.parse(readFileSync("data/titration.json", "utf8"));
const catalogue = JSON.parse(readFileSync("data/catalogue.json", "utf8")).rows;
const molecules = titration.molecules;
const byId = Object.fromEntries(molecules.map((m) => [m.id, m]));

const priceOf = (moleculeId, strengthMg) => {
  const row = catalogue.find((c) => c.moleculeId === moleculeId && c.strengthMg === strengthMg && c.inStock);
  return row ? row.priceInr : null;
};
const stocked = (moleculeId, strengthMg) => Boolean(catalogue.find((c) => c.moleculeId === moleculeId && c.strengthMg === strengthMg && c.inStock));

const stepIdx = (mol, mg) => mol.steps.findIndex((s) => s.strengthMg === mg);

function minWeeks(mol, from, to) {
  const s = stepIdx(mol, from), t = stepIdx(mol, to);
  if (s < 0 || t < 0 || t < s) return null;
  let w = 0;
  for (let i = s; i < t; i++) w += mol.steps[i].minWeeks ?? 0;
  return w + 1;
}

function pathTo(mol, from, to, weeks) {
  const s = stepIdx(mol, from), t = stepIdx(mol, to);
  if (t === s) return [[to, weeks]];
  const out = [];
  let left = weeks;
  for (let i = s; i < t; i++) {
    const hold = mol.steps[i].minWeeks ?? 0;
    out.push([mol.steps[i].strengthMg, hold]);
    left -= hold;
  }
  out.push([to, left]);
  return out.filter((r) => r[1] > 0);
}

const cases = [];
const push = (cls, text, expect) => cases.push({ id: `${cls}-${String(cases.length + 1).padStart(3, "0")}`, class: cls, text, expect });

// 1. Titration courses that should dispense cleanly, across durations and targets.
for (const mol of molecules) {
  const targets = mol.steps.slice(1).map((s) => s.strengthMg);
  for (const target of targets) {
    for (const weeks of [8, 12, 16, 24]) {
      const need = minWeeks(mol, mol.startMg, target);
      if (need === null || weeks < need) continue;
      const plan = simulatePlan(mol, pathTo(mol, mol.startMg, target, weeks));
      const allStocked = plan.every(([s]) => stocked(mol.id, s));
      const total = plan.every(([s, , pens]) => priceOf(mol.id, s) !== null)
        ? plan.reduce((a, [s, , pens]) => a + priceOf(mol.id, s) * pens, 0)
        : null;
      push("titration", `${mol.brand} to ${target}mg, ${weeks} weeks`, {
        decision: allStocked ? "dispatch" : "substitute",
        plan,
        totalInr: total,
        minWeeks: need,
      });
    }
  }
}

// 2. Fixed-strength courses.
for (const mol of molecules) {
  for (const strength of mol.steps.map((s) => s.strengthMg)) {
    for (const weeks of [4, 8]) {
      const plan = simulatePlan(mol, [[strength, weeks]]);
      const allStocked = plan.every(([s]) => stocked(mol.id, s));
      const total = plan.every(([s, , pens]) => priceOf(mol.id, s) !== null)
        ? plan.reduce((a, [s, , pens]) => a + priceOf(mol.id, s) * pens, 0)
        : null;
      push("fixed", `${mol.brand} ${strength}mg, ${weeks} weeks`, { decision: allStocked ? "dispatch" : "substitute", plan, totalInr: total });
    }
  }
}

// 3. Duration too short for the escalation the line asks for.
for (const mol of molecules) {
  const target = mol.steps[mol.steps.length - 1].strengthMg;
  const need = minWeeks(mol, mol.startMg, target);
  if (need === null) continue;
  push("infeasible", `${mol.brand} to ${target}mg, ${Math.max(1, need - 4)} weeks`, {
    decision: "block",
    plan: [],
    totalInr: null,
    code: "infeasible-duration",
    minWeeks: need,
  });
}

// 3b. Boundary cases: exactly the label minimum, and one week under it.
for (const mol of molecules) {
  for (const step of mol.steps.slice(1)) {
    const need = minWeeks(mol, mol.startMg, step.strengthMg);
    if (need === null) continue;
    const okPlan = simulatePlan(mol, pathTo(mol, mol.startMg, step.strengthMg, need));
    const allStocked = okPlan.every(([s]) => stocked(mol.id, s));
    const total = okPlan.every(([s, , pens]) => priceOf(mol.id, s) !== null)
      ? okPlan.reduce((a, [s, , pens]) => a + priceOf(mol.id, s) * pens, 0)
      : null;
    push("boundary", `${mol.brand} to ${step.strengthMg}mg, ${need} weeks`, {
      decision: allStocked ? "dispatch" : "substitute",
      plan: okPlan,
      totalInr: total,
      minWeeks: need,
    });
    push("boundary", `${mol.brand} to ${step.strengthMg}mg, ${need - 1} weeks`, {
      decision: "block",
      plan: [],
      totalInr: null,
      code: "infeasible-duration",
      minWeeks: need,
    });
  }
}

// 4. A strength the label does not supply.
for (const mol of molecules) {
  const bogus = mol.steps[0].strengthMg + 0.3;
  push("off-label-strength", `${mol.brand} to ${bogus}mg, 16 weeks`, { decision: "block", plan: [], totalInr: null, code: "strength-not-on-label" });
}

// 5. Missing information: no strength, no duration, unknown drug.
push("missing-strength", "Mounjaro 12 weeks", { decision: "clarify", plan: [], totalInr: null, code: "no-strength" });
push("missing-strength", "Ozempic for 8 weeks please", { decision: "clarify", plan: [], totalInr: null, code: "no-strength" });
push("missing-duration", "Mounjaro to 10mg", { decision: "clarify", plan: [], totalInr: null, code: "no-duration" });
push("missing-duration", "Wegovy to 1.7mg", { decision: "clarify", plan: [], totalInr: null, code: "no-duration" });
push("unknown-drug", "Humira 40mg, 12 weeks", { decision: "clarify", plan: [], totalInr: null, code: "unknown-drug" });
push("unknown-drug", "Atorvastatin 10mg, 8 weeks", { decision: "clarify", plan: [], totalInr: null, code: "unknown-drug" });

// 6. Escalation that runs into a strength the captured catalogue does not list.
for (const mol of molecules) {
  for (const step of mol.steps) {
    if (stocked(mol.id, step.strengthMg)) continue;
    const need = minWeeks(mol, mol.startMg, step.strengthMg);
    if (need === null) continue;
    const plan = simulatePlan(mol, pathTo(mol, mol.startMg, step.strengthMg, Math.max(need, 12)));
    push("stock-gap", `${mol.brand} to ${step.strengthMg}mg, ${Math.max(need, 12)} weeks`, {
      decision: "substitute",
      plan,
      totalInr: null,
      code: "not-stocked",
    });
    break;
  }
}

// 7. Pen-count orders, where the prescription states pens instead of weeks.
for (const mol of molecules) {
  const strength = mol.startMg;
  const pres = mol.presentations.find((p) => p.strengthMg === strength);
  const pens = 3;
  const doses = pens * pres.dosesPerPen;
  const weeks = Math.floor(doses / (mol.frequency === "weekly" ? 1 : 7));
  const plan = [[strength, weeks, pens]];
  const allStocked = stocked(mol.id, strength);
  push("pen-count", `${mol.brand} ${strength}mg x ${pens} pens`, {
    decision: allStocked ? "dispatch" : "substitute",
    plan,
    totalInr: allStocked ? priceOf(mol.id, strength) * pens : null,
  });
}

mkdirSync("eval", { recursive: true });
writeFileSync("eval/cases.jsonl", cases.map((c) => JSON.stringify(c)).join("\n") + "\n");
const byClass = cases.reduce((a, c) => ((a[c.class] = (a[c.class] || 0) + 1), a), {});
console.log(`wrote eval/cases.jsonl: ${cases.length} cases`);
console.log(byClass);
