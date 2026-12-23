// Builds data/titration.json (schedules hand-transcribed from the label text in data/reference.json,
// with the label quote attached to each one) and data/catalogue.json (real MrMed product cards).
import { readFileSync, writeFileSync } from "node:fs";

const ref = JSON.parse(readFileSync("data/reference.json", "utf8"));
const byBrand = Object.fromEntries(ref.products.map((p) => [p.brand, p]));
const q = (brand) => byBrand[brand] || {};

const SCHEDULES = [
  {
    id: "tirzepatide-mounjaro", brand: "Mounjaro", generic: "tirzepatide", route: "subcutaneous", frequency: "weekly",
    maxMg: 15, startMg: 2.5,
    steps: [[2.5, 4], [5, 4], [7.5, 4], [10, 4], [12.5, 4], [15, null]],
    presentations: [[2.5, "KwikPen", 4], [5, "KwikPen", 4], [7.5, "KwikPen", 4], [10, "KwikPen", 4], [12.5, "KwikPen", 4], [15, "KwikPen", 4]],
    inUseDays: 30,
    scheduleQuote: "The recommended starting dosage is 2.5 mg injected subcutaneously once weekly. After 4 weeks, increase to 5 mg injected subcutaneously once weekly. If additional glycemic control is needed, increase the dosage in 2.5 mg increments after at least 4 weeks on the current dose. Maximum dosage: 15 mg subcutaneously once weekly.",
    packsQuote: "The multi-dose vials and single-patient-use KwikPen each contain 4 doses.",
  },
  {
    id: "semaglutide-wegovy", brand: "Wegovy", generic: "semaglutide", route: "subcutaneous", frequency: "weekly",
    maxMg: 2.4, startMg: 0.25,
    steps: [[0.25, 4], [0.5, 4], [1, 4], [1.7, 4], [2.4, null]],
    presentations: [[0.25, "single-dose pen", 1], [0.5, "single-dose pen", 1], [1, "single-dose pen", 1], [1.7, "single-dose pen", 1], [2.4, "single-dose pen", 1]],
    inUseDays: null,
    scheduleQuote: "Initiate at 0.25 mg once weekly for 4 weeks. Then follow the dosage escalation schedule, titrating every 4 weeks to achieve the maintenance dosage. The maintenance dosage of WEGOVY in adults is either 2.4 mg (recommended) or 1.7 mg once weekly.",
    packsQuote: ".5 mL in a SYRINGE, PLASTIC / 4 in a CARTON",
  },
  {
    id: "semaglutide-ozempic", brand: "Ozempic", generic: "semaglutide", route: "subcutaneous", frequency: "weekly",
    maxMg: 2, startMg: 0.25,
    steps: [[0.25, 4], [0.5, 4], [1, 4], [2, null]],
    presentations: [[0.25, "multi-dose pen", 4], [0.5, "multi-dose pen", 4], [1, "multi-dose pen", 4], [2, "multi-dose pen", 4]],
    inUseDays: 56,
    scheduleQuote: "Start at 0.25 mg once weekly. After 4 weeks, increase the dosage to 0.5 mg once weekly. If additional glycemic control is needed, increase the dosage to 1 mg once weekly after at least 4 weeks on the 0.5 mg dose. If additional glycemic control is needed, increase the dosage to 2 mg once weekly after at least 4 weeks on the 1 mg dosage.",
    packsQuote: "0.25 mg 0.5 mg 2 mg / 3 mL 0.68 mg/mL; 1 mg 4 mg / 3 mL 1.34 mg/mL; 2 mg 8 mg / 3 mL 2.68 mg/mL",
  },
  {
    id: "liraglutide-victoza", brand: "Victoza", generic: "liraglutide", route: "subcutaneous", frequency: "daily",
    maxMg: 1.8, startMg: 0.6,
    steps: [[0.6, 1], [1.2, 1], [1.8, null]],
    presentations: [[0.6, "multi-dose pen", 30], [1.2, "multi-dose pen", 15], [1.8, "multi-dose pen", 10]],
    inUseDays: 30,
    scheduleQuote: "Initiate at 0.6 mg injected subcutaneously once daily for one week then increase to 1.2 mg daily. If additional glycemic control is required, increase the dose to 1.8 mg daily after one week of treatment with the 1.2 mg daily dose.",
    packsQuote: "18 mg/3 mL (6 mg/mL) solution in a prefilled, single-patient-use pen that delivers doses of 0.6 mg, 1.2 mg, or 1.8 mg",
  },
  {
    id: "liraglutide-saxenda", brand: "Saxenda", generic: "liraglutide", route: "subcutaneous", frequency: "daily",
    maxMg: 3, startMg: 0.6,
    steps: [[0.6, 1], [1.2, 1], [1.8, 1], [2.4, 1], [3, null]],
    presentations: [[0.6, "multi-dose pen", 30], [1.2, "multi-dose pen", 15], [1.8, "multi-dose pen", 10], [2.4, "multi-dose pen", 7], [3, "multi-dose pen", 6]],
    inUseDays: 30,
    scheduleQuote: "Initiate at 0.6 mg per day for one week. In weekly intervals, increase the dose until a dose of 3 mg is reached.",
    packsQuote: "3 mL single-patient-use prefilled pen that delivers doses of 0.6 mg, 1.2 mg, 1.8 mg, 2.4 mg or 3 mg",
  },
  {
    id: "dulaglutide-trulicity", brand: "Trulicity", generic: "dulaglutide", route: "subcutaneous", frequency: "weekly",
    maxMg: 4.5, startMg: 0.75,
    steps: [[0.75, 4], [1.5, 4], [3, 4], [4.5, null]],
    presentations: [[0.75, "single-dose pen", 1], [1.5, "single-dose pen", 1], [3, "single-dose pen", 1], [4.5, "single-dose pen", 1]],
    inUseDays: 14,
    scheduleQuote: "Recommended starting dosage is 0.75 mg injected subcutaneously once weekly. After 4 weeks, the dosage may be increased to 1.5 mg once weekly for additional glycemic control. If additional glycemic control is needed, increase dosage in 1.5 mg increments after at least 4 weeks on the current dosage. Maximum recommended dosage is 4.5 mg injected subcutaneously once weekly.",
    packsQuote: "packaged in a cardboard outer carton containing 4 single-dose TRULICITY pens",
  },
];

const molecules = SCHEDULES.map((s) => {
  const label = q(s.brand.toUpperCase());
  return {
    id: s.id, brand: s.brand, generic: s.generic, route: s.route, frequency: s.frequency,
    maxMg: s.maxMg, startMg: s.startMg,
    steps: s.steps.map(([strengthMg, minWeeks]) => ({ strengthMg, minWeeks })),
    presentations: s.presentations.map(([strengthMg, device, dosesPerPen]) => ({ strengthMg, device, dosesPerPen, inUseDays: s.inUseDays })),
    storage: {
      coldChain: Boolean(label.cold_chain_quote),
      storageQuote: label.cold_chain_quote || "cold-chain quote not found in the label snapshot",
      inUseQuote: label.in_use_quote || null,
    },
    label: {
      set_id: label.set_id || null,
      effective_time: label.effective_time || null,
      scheduleQuote: s.scheduleQuote,
      strengthsQuote: label.strengths_text || "",
      packsQuote: s.packsQuote,
    },
  };
});
writeFileSync("data/titration.json", JSON.stringify({ built_at: new Date().toISOString(), molecules }, null, 1));

// ---- catalogue: real MrMed product cards, captured from the public storefront ----
const BRAND_TO_MOLECULE = {
  Mounjaro: "tirzepatide-mounjaro",
  Wegovy: "semaglutide-wegovy",
  Ozempic: "semaglutide-ozempic",
  Victoza: "liraglutide-victoza",
};
const cards = JSON.parse(readFileSync("data/mrmed_cards.json", "utf8"));
const catalogue = cards.map((c) => {
  const brand = Object.keys(BRAND_TO_MOLECULE).find((b) => c.name.toLowerCase().startsWith(b.toLowerCase())) || null;
  const strength = Number((c.name.match(/([\d.]+)\s*mg/i) || [])[1]);
  return {
    brand: brand || c.name.split(" ")[0],
    name: c.name,
    strengthMg: Number.isFinite(strength) ? strength : null,
    device: /kwikpen/i.test(c.name) ? "KwikPen" : /flextouch/i.test(c.name) ? "FlexTouch" : /injection/i.test(c.name) ? "Injection" : "Tablet",
    moleculeId: brand ? BRAND_TO_MOLECULE[brand] : null,
    priceInr: c.price,
    mrpInr: c.mrp,
    inStock: !c.out_of_stock,
    coldChainFlag: c.flags.includes("Cold Chain"),
    rxRequired: c.flags.includes("Rx Required"),
    source: "https://mrmed.in/ home page product cards, captured 2026-12-23",
  };
});
writeFileSync("data/catalogue.json", JSON.stringify({ captured_at: "2026-12-23", source: "https://mrmed.in/", rows: catalogue }, null, 1));

console.log(`titration.json: ${molecules.length} molecules`);
console.log(`catalogue.json: ${catalogue.length} rows, ${catalogue.filter((r) => r.moleculeId).length} mapped to a label, ${catalogue.filter((r) => !r.moleculeId).length} left unmapped`);
for (const m of molecules) console.log(` - ${m.brand}: ${m.steps.length} steps, coldChain=${m.storage.coldChain}, inUse=${m.presentations[0].inUseDays}`);
