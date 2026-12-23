import type { CatalogueRow, Evaluation, Finding, Molecule, PlanRow } from "./types.js";
import { parseIntakeLine } from "./parse.js";
import { minimumWeeksToReach, planFlat, planTitration, pricePlan, stepIndex } from "./plan.js";

export interface Context {
  molecules: Molecule[];
  catalogue: CatalogueRow[];
}

const money = (n: number) => `INR ${n.toLocaleString("en-IN")}`;

export function evaluateLine(text: string, ctx: Context): Evaluation {
  const parsed = parseIntakeLine(text, ctx.molecules);
  const findings: Finding[] = [];
  const stop = (code: string, message: string, labelQuote?: string) =>
    findings.push({ code, severity: "stop", message, labelQuote });

  const molecule = ctx.molecules.find((m) => m.id === parsed.moleculeId) ?? null;

  const finish = (decision: Evaluation["decision"], plan: PlanRow[] = []): Evaluation => ({
    raw: parsed.raw,
    moleculeId: parsed.moleculeId,
    decision,
    plan,
    totalInr: plan.length && plan.every((p) => p.lineTotalInr !== null) ? plan.reduce((a, p) => a + (p.lineTotalInr ?? 0), 0) : null,
    coldChain: molecule ? molecule.storage.coldChain : false,
    requiresPharmacist: decision !== "dispatch",
    findings,
    minimumWeeks: null,
    requestedWeeks: parsed.weeks,
  });

  if (!molecule) {
    stop("unknown-drug", "No molecule in the reference set matches this line. Route to a pharmacist rather than guessing a drug.");
    for (const issue of parsed.issues) findings.push({ code: "parse", severity: "warn", message: issue });
    return finish("clarify");
  }

  const startMg = parsed.startMg;
  const targetMg = parsed.targetMg;

  if (targetMg === null && startMg === null) {
    stop("no-strength", "Line states no strength. A dispense plan cannot be built from a duration alone.");
    return finish("clarify");
  }

  // Flat order at a fixed strength.
  if (targetMg === null && startMg !== null) {
    if (stepIndex(molecule, startMg) < 0) {
      stop(
        "strength-not-on-label",
        `${startMg} mg is not a strength this label supplies. Labelled strengths: ${molecule.steps.map((s) => s.strengthMg).join(", ")} mg.`,
        molecule.label.strengthsQuote,
      );
      return finish("block");
    }
    if (startMg > molecule.maxMg) {
      stop("above-max", `${startMg} mg is above the labelled maximum of ${molecule.maxMg} mg.`, molecule.label.scheduleQuote);
      return finish("block");
    }
    if (parsed.pens !== null && parsed.weeks === null) {
      const rows = pricePlan(molecule, planFlat(molecule, startMg, 0), () => null);
      const pens = parsed.pens;
      const weeks = pens * (rows[0] ? 1 : 1);
      void weeks;
      const unit = unitPriceFor(ctx, molecule, startMg);
      const device = molecule.presentations.find((p) => p.strengthMg === startMg);
      const plan: PlanRow[] = [{
        strengthMg: startMg,
        weeks: Math.floor((pens * (device?.dosesPerPen ?? 1)) / (molecule.frequency === "weekly" ? 1 : 7)),
        doses: pens * (device?.dosesPerPen ?? 1),
        device: device?.device ?? "unknown",
        pens,
        unitPriceInr: unit,
        lineTotalInr: unit === null ? null : unit * pens,
        inStock: false,
        reason: "pen count taken from the prescription as written",
      }];
      applyStock(molecule, plan, ctx, findings);
      const decision = plan.every((p) => p.inStock) ? "dispatch" : "substitute";
      return finish(decision, plan);
    }
    if (parsed.weeks === null) {
      stop("no-duration", "No duration on the line, so the number of pens cannot be computed.");
      return finish("clarify");
    }
    const plan = pricePlan(molecule, planFlat(molecule, startMg, parsed.weeks), (s) => unitPriceFor(ctx, molecule, s));
    if (startMg !== molecule.startMg) {
      findings.push({
        code: "starts-above-start",
        severity: "warn",
        message: `Course starts at ${startMg} mg, but this label starts at ${molecule.startMg} mg. That is a prescriber decision, not a fulfilment error: confirm the prescription before dispatch.`,
        labelQuote: molecule.label.scheduleQuote,
      });
    }
    applyStock(molecule, plan, ctx, findings);
    const decision = plan.every((p) => p.inStock) ? "dispatch" : "substitute";
    return finish(decision, plan);
  }

  // Titration to a stated target.
  const start = startMg ?? molecule.startMg;
  const target = targetMg as number;
  if (stepIndex(molecule, target) < 0) {
    stop(
      "strength-not-on-label",
      `Target ${target} mg is not a strength this label supplies. Labelled strengths: ${molecule.steps.map((s) => s.strengthMg).join(", ")} mg.`,
      molecule.label.strengthsQuote,
    );
    return finish("block");
  }
  if (stepIndex(molecule, start) < 0) {
    stop("strength-not-on-label", `Start strength ${start} mg is not on this label.`, molecule.label.strengthsQuote);
    return finish("block");
  }
  const minWeeks = minimumWeeksToReach(molecule, start, target);
  if (minWeeks === null) {
    stop("bad-path", `${target} mg cannot be reached from ${start} mg on this label.`, molecule.label.scheduleQuote);
    return finish("block");
  }
  if (parsed.weeks === null) {
    stop("no-duration", "A titration needs a course length to allocate pens across strengths.");
    const ev = finish("clarify");
    ev.minimumWeeks = minWeeks;
    return ev;
  }
  if (parsed.weeks < minWeeks) {
    stop(
      "infeasible-duration",
      `${parsed.weeks} weeks is shorter than the label allows for ${start} mg to ${target} mg, which needs at least ${minWeeks} weeks (each intermediate strength held for its label minimum). Dispensing this would either skip an escalation or run the course past its stated length.`,
      molecule.label.scheduleQuote,
    );
    const ev = finish("block");
    ev.minimumWeeks = minWeeks;
    return ev;
  }
  const rows = planTitration(molecule, start, target, parsed.weeks);
  if (!rows) {
    stop("bad-path", "No label-conformant path from the stated start to the stated target.", molecule.label.scheduleQuote);
    return finish("block");
  }
  const plan = pricePlan(molecule, rows, (s) => unitPriceFor(ctx, molecule, s));
  findings.push({
    code: "titration-path",
    severity: "info",
    message: `Label path from ${start} mg to ${target} mg: ${plan.map((p) => `${p.strengthMg} mg for ${p.weeks} wk`).join(", ")}.`,
    labelQuote: molecule.label.scheduleQuote,
  });
  applyStock(molecule, plan, ctx, findings);
  const decision = plan.every((p) => p.inStock) ? "dispatch" : "substitute";
  const ev = finish(decision, plan);
  ev.minimumWeeks = minWeeks;
  return ev;
}

function unitPriceFor(ctx: Context, molecule: Molecule, strengthMg: number): number | null {
  const row = ctx.catalogue.find(
    (c) => c.moleculeId === molecule.id && c.strengthMg === strengthMg && c.inStock,
  );
  return row ? row.priceInr : null;
}

function applyStock(molecule: Molecule, plan: PlanRow[], ctx: Context, findings: Finding[]): void {
  for (const p of plan) {
    const rows = ctx.catalogue.filter((c) => c.moleculeId === molecule.id && c.strengthMg === p.strengthMg);
    const inStock = rows.find((c) => c.inStock);
    p.inStock = Boolean(inStock);
    if (inStock) {
      p.unitPriceInr = inStock.priceInr;
      p.lineTotalInr = inStock.priceInr * p.pens;
      continue;
    }
    p.unitPriceInr = null;
    p.lineTotalInr = null;
    const anyRow = rows[0];
    findings.push({
      code: anyRow ? "out-of-stock" : "not-stocked",
      severity: "stop",
      message: anyRow
        ? `${p.strengthMg} mg is listed but out of stock, so this plan cannot ship as written. Do not substitute a different strength or molecule to fill the gap: the escalation breaks at ${p.weeks} week(s).`
        : `${p.strengthMg} mg is not in the catalogue at all, so the escalation breaks at this step.`,
    });
  }
  if (molecule.storage.coldChain) {
    findings.push({
      code: "cold-chain",
      severity: "info",
      message: `Cold chain required for every pen in this order: 2 to 8 C in transit and storage.${molecule.storage.inUseQuote ? " " + molecule.storage.inUseQuote : ""}`,
      labelQuote: molecule.storage.storageQuote,
    });
  }
  if (plan.some((p) => p.pens > 1)) {
    findings.push({
      code: "multi-pen",
      severity: "info",
      message: "Order contains more than one pen. Cold-chain packaging must cover the whole order and the in-use window starts on first use, not on delivery.",
    });
  }
  void money;
}
