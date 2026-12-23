import type { Molecule, ParseResult } from "./types.js";

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, sixteen: 16, twenty: 20, twentyfour: 24,
};

function numberAfter(text: string, re: RegExp): number | null {
  const m = text.match(re);
  if (!m) return null;
  const raw = (m[1] || "").trim().toLowerCase();
  const asWord = WORD_NUMBERS[raw];
  if (asWord !== undefined) return asWord;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parses one intake line. The grammar is deliberately small and documented in the README:
 *   <brand> to <target>mg, <weeks> weeks
 *   <brand> <strength>mg, <weeks> weeks
 *   <brand> <strength>mg x <pens> pens
 * Anything the parser cannot read becomes an issue, and an issue always routes to a human.
 */
export function parseIntakeLine(text: string, molecules: Molecule[]): ParseResult {
  const raw = text.trim();
  const issues: string[] = [];
  const lower = raw.toLowerCase();

  const byBrand = molecules.find((m) => lower.includes(m.brand.toLowerCase()));
  const byGeneric = byBrand ? null : molecules.find((m) => lower.includes(m.generic.toLowerCase()));
  const molecule = byBrand ?? byGeneric ?? null;
  const brandToken = molecule ? (byBrand ? molecule.brand : molecule.generic) : raw.split(/[\s,]+/)[0] || null;
  if (!molecule) issues.push("drug not recognised: no molecule in the reference set matches this line");

  const targetMatch = lower.match(/\bto\s+([\d.]+)\s*mg/);
  const targetMg = targetMatch ? Number(targetMatch[1]) : null;

  // A strength written without "to" is a flat order at that strength.
  const strengthMatch = lower.match(/(?<!to\s)\b([\d.]+)\s*mg(?!\s*(?:per|\/))/);
  const flatMg = !targetMatch && strengthMatch ? Number(strengthMatch[1]) : null;

  const weeks = numberAfter(lower, /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|sixteen|twenty|twentyfour)\s*(?:weeks?|wks?|w)\b/);
  const pens = numberAfter(lower, /\b(?:x|×)\s*(\d+|one|two|three|four|five|six)\s*(?:pens?|devices?|pack(?:s)?)\b/)
    ?? numberAfter(lower, /\b(\d+|one|two|three|four|five|six)\s*(?:pens?|devices?)\b/);

  if (weeks === null && pens === null && molecule) {
    issues.push("no duration or pen count on the line, so the dispense quantity cannot be computed");
  }
  if (weeks !== null && weeks <= 0) issues.push("duration must be at least one week");
  if (molecule && targetMg === null && flatMg === null) {
    issues.push("no strength stated: neither a target strength to titrate to nor a fixed strength");
  }

  return {
    raw,
    brandToken,
    moleculeId: molecule ? molecule.id : null,
    targetMg,
    startMg: flatMg,
    weeks,
    pens,
    issues,
  };
}
