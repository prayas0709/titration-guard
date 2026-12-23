export type Frequency = "weekly" | "daily";
export type Decision = "dispatch" | "substitute" | "clarify" | "block";
export type Severity = "info" | "warn" | "stop";

export interface Step {
  strengthMg: number;
  /** Label-stated minimum weeks at this strength before escalating. null on the final/target step. */
  minWeeks: number | null;
}

export interface Presentation {
  strengthMg: number;
  device: string;
  /** Doses a single pen holds at its labelled dose. */
  dosesPerPen: number;
  /** Days a pen may be used after first use, when the label states one. */
  inUseDays: number | null;
}

export interface Storage {
  coldChain: boolean;
  storageQuote: string;
  inUseQuote: string | null;
}

export interface Molecule {
  id: string;
  brand: string;
  generic: string;
  route: string;
  frequency: Frequency;
  maxMg: number;
  startMg: number;
  /** Ordered strengths the label allows, cheapest first. */
  steps: Step[];
  presentations: Presentation[];
  storage: Storage;
  label: { set_id: string; effective_time: string; scheduleQuote: string; strengthsQuote: string; packsQuote: string | null };
}

export interface CatalogueRow {
  brand: string;
  name: string;
  strengthMg: number;
  device: string;
  moleculeId: string | null;
  priceInr: number;
  mrpInr: number;
  inStock: boolean;
  coldChainFlag: boolean;
  rxRequired: boolean;
  source: string;
}

export interface IntakeRequest {
  /** Raw line as typed at the intake desk. */
  text: string;
}

export interface ParseResult {
  raw: string;
  brandToken: string | null;
  moleculeId: string | null;
  targetMg: number | null;
  startMg: number | null;
  weeks: number | null;
  pens: number | null;
  issues: string[];
}

export interface PlanRow {
  strengthMg: number;
  weeks: number;
  doses: number;
  device: string;
  pens: number;
  unitPriceInr: number | null;
  lineTotalInr: number | null;
  inStock: boolean;
  reason: string;
}

export interface Finding {
  code: string;
  severity: Severity;
  message: string;
  labelQuote?: string;
}

export interface Evaluation {
  raw: string;
  moleculeId: string | null;
  decision: Decision;
  plan: PlanRow[];
  totalInr: number | null;
  coldChain: boolean;
  requiresPharmacist: boolean;
  findings: Finding[];
  minimumWeeks: number | null;
  requestedWeeks: number | null;
}
