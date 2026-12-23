import type { Molecule, PlanRow, Presentation } from "./types.js";

export function dosesPerWeek(m: Molecule): number {
  return m.frequency === "weekly" ? 1 : 7;
}

export function presentationFor(m: Molecule, strengthMg: number): Presentation | null {
  return m.presentations.find((p) => p.strengthMg === strengthMg) ?? null;
}

export function stepIndex(m: Molecule, strengthMg: number): number {
  return m.steps.findIndex((s) => s.strengthMg === strengthMg);
}

/**
 * Pens needed for a number of weeks at one strength.
 * Two label limits apply and both are honoured: the doses a pen physically holds, and the
 * in-use window after first use (a daily pen opened on day 1 is discarded on day 30 whatever is left).
 */
export function pensFor(m: Molecule, strengthMg: number, weeks: number): { pens: number; doses: number; device: string } {
  const p = presentationFor(m, strengthMg);
  if (!p) return { pens: 0, doses: 0, device: "unknown" };
  const doses = weeks * dosesPerWeek(m);
  const byDoses = Math.ceil(doses / p.dosesPerPen);
  const byInUse = p.inUseDays ? Math.ceil((weeks * 7) / p.inUseDays) : 1;
  return { pens: Math.max(byDoses, byInUse), doses, device: p.device };
}

export interface StrengthWeeks {
  strengthMg: number;
  weeks: number;
  reason: string;
}

/**
 * Minimum weeks a label-conformant path from `startMg` to `targetMg` needs:
 * every intermediate strength must be held for its label minimum, and the target for at least one week.
 */
export function minimumWeeksToReach(m: Molecule, startMg: number, targetMg: number): number | null {
  const s = stepIndex(m, startMg);
  const t = stepIndex(m, targetMg);
  if (s < 0 || t < 0 || t < s) return null;
  let weeks = 0;
  for (let i = s; i < t; i++) {
    const step = m.steps[i];
    weeks += step.minWeeks ?? 0;
  }
  return weeks + 1;
}

/** Allocates a total week count across the escalation path, giving intermediate steps their label minimum. */
export function planTitration(m: Molecule, startMg: number, targetMg: number, weeks: number): StrengthWeeks[] | null {
  const s = stepIndex(m, startMg);
  const t = stepIndex(m, targetMg);
  if (s < 0 || t < 0 || t < s) return null;
  if (t === s) {
    return [{ strengthMg: targetMg, weeks, reason: "single strength for the whole course" }];
  }
  const rows: StrengthWeeks[] = [];
  let left = weeks;
  for (let i = s; i < t; i++) {
    const hold = m.steps[i].minWeeks ?? 0;
    rows.push({ strengthMg: m.steps[i].strengthMg, weeks: hold, reason: `label minimum before escalating to ${m.steps[i + 1].strengthMg} mg` });
    left -= hold;
  }
  rows.push({ strengthMg: targetMg, weeks: left, reason: "remaining weeks at the stated target strength" });
  return rows.filter((r) => r.weeks > 0);
}

export function planFlat(m: Molecule, strengthMg: number, weeks: number): StrengthWeeks[] {
  return [{ strengthMg, weeks, reason: "fixed strength as written on the prescription" }];
}

export function pricePlan(m: Molecule, rows: StrengthWeeks[], unitPrice: (strengthMg: number) => number | null): PlanRow[] {
  return rows.map((r) => {
    const { pens, doses, device } = pensFor(m, r.strengthMg, r.weeks);
    const unit = unitPrice(r.strengthMg);
    return {
      strengthMg: r.strengthMg,
      weeks: r.weeks,
      doses,
      device,
      pens,
      unitPriceInr: unit,
      lineTotalInr: unit === null ? null : unit * pens,
      inStock: false,
      reason: r.reason,
    };
  });
}
