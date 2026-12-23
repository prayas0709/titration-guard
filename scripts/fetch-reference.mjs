// Pull public openFDA drug-label facts for the titration injectables this repo models.
// Keyless, no auth. Writes a committed snapshot so tests and the demo run offline.
import { writeFileSync } from "node:fs";

const BRANDS = ["MOUNJARO", "WEGOVY", "OZEMPIC", "VICTOZA", "SAXENDA", "TRULICITY"];
const BASE = "https://api.fda.gov/drug/label.json";
const pick = (r, f) => (Array.isArray(r[f]) && r[f].length ? r[f].join("\n").trim() : null);

/** Every string the label carries, so quote extraction does not depend on which section a fact sits in. */
const allText = (r) =>
  Object.values(r).filter(Array.isArray).flat().filter((v) => typeof v === "string").join("\n");

const COLD = /[^.\n]{0,170}(?:2\s*[º°]?\s*C\s*to\s*8|refrigerat)[^.\n]{0,200}\./i;
const INUSE = /[^.\n]{0,170}(?:30 days|14 days|56 days)[^.\n]{0,170}\./i;

// A label is useful to us only if it carries dosing text, strengths and storage text.
const score = (r) => {
  const blob = allText(r);
  let s = 0;
  if (pick(r, "dosage_and_administration")) s += 3;
  if (pick(r, "dosage_forms_and_strengths")) s += 2;
  if (COLD.test(blob)) s += 3;
  if (INUSE.test(blob)) s += 1;
  return s;
};

const out = { fetched_at: new Date().toISOString(), source: BASE, query: {}, products: [] };
for (const brand of BRANDS) {
  const url = `${BASE}?search=openfda.brand_name:%22${brand}%22&limit=10`;
  const res = await fetch(url);
  if (!res.ok) { out.query[brand] = { status: res.status }; continue; }
  const body = await res.json();
  const results = (body.results || []).slice().sort((a, b) => score(b) - score(a));
  const r = results[0];
  if (!r) { out.query[brand] = { status: res.status, hits: 0 }; continue; }
  const blob = allText(r);
  out.query[brand] = { status: res.status, hits: body.meta?.results?.total ?? results.length, chosen_score: score(r) };
  out.products.push({
    brand,
    generic_name: (r.openfda?.generic_name || [null])[0],
    route: (r.openfda?.route || [null])[0],
    manufacturer: (r.openfda?.manufacturer_name || [null])[0],
    set_id: r.set_id,
    effective_time: r.effective_time,
    strengths_text: pick(r, "dosage_forms_and_strengths"),
    how_supplied: pick(r, "how_supplied"),
    dosage_and_administration: pick(r, "dosage_and_administration"),
    cold_chain_quote: (blob.match(COLD) || [null])[0]?.trim() ?? null,
    in_use_quote: (blob.match(INUSE) || [null])[0]?.trim() ?? null,
  });
}
writeFileSync("data/reference.json", JSON.stringify(out, null, 1));
console.log(`wrote data/reference.json: ${out.products.length} products`);
for (const p of out.products) {
  console.log(` - ${p.brand} (${p.generic_name}) eff=${p.effective_time} score=${out.query[p.brand].chosen_score}`);
  console.log(`   cold: ${(p.cold_chain_quote || "NOT FOUND").replace(/\s+/g, " ").slice(0, 150)}`);
  console.log(`   in-use: ${(p.in_use_quote || "NOT FOUND").replace(/\s+/g, " ").slice(0, 150)}`);
}
