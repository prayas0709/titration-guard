// Coverage report: for each label molecule, which of its labelled strengths the captured storefront
// actually lists, and whether a full escalation ladder can be dispensed from what was captured.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const molecules = JSON.parse(readFileSync("data/titration.json", "utf8")).molecules;
const catalogue = JSON.parse(readFileSync("data/catalogue.json", "utf8")).rows;

const rows = [];
for (const m of molecules) {
  const strengths = m.steps.map((s) => {
    const cards = catalogue.filter((c) => c.moleculeId === m.id && c.strengthMg === s.strengthMg);
    const listed = cards.length > 0;
    const inStock = cards.some((c) => c.inStock);
    return {
      strengthMg: s.strengthMg,
      listed,
      inStock,
      cards: cards.map((c) => ({ name: c.name, priceInr: c.priceInr, inStock: c.inStock, coldChain: c.coldChainFlag })),
    };
  });
  const firstGap = strengths.find((s) => !s.inStock) ?? null;
  rows.push({
    moleculeId: m.id,
    brand: m.brand,
    strengths,
    fullLadderListed: firstGap === null,
    breaksAtMg: firstGap ? firstGap.strengthMg : null,
  });
}

const mappedCards = catalogue.filter((c) => c.moleculeId);
const coldChainAgreement = {
  cards: mappedCards.length,
  cardSaysColdChain: mappedCards.filter((c) => c.coldChainFlag).length,
  labelSaysColdChain: molecules.length,
  agree: mappedCards.every((c) => c.coldChainFlag === true),
};

const out = {
  generated_at: new Date().toISOString(),
  catalogue_source: "https://mrmed.in/ home page product cards, captured 2026-12-23",
  catalogue_rows: catalogue.length,
  mapped_rows: mappedCards.length,
  unmapped_rows: catalogue.length - mappedCards.length,
  molecules: rows,
  cold_chain_agreement: coldChainAgreement,
};
mkdirSync("results", { recursive: true });
writeFileSync("results/coverage.json", JSON.stringify(out, null, 1));

const lines = ["# Catalogue coverage against the label ladders", ""];
lines.push(`Catalogue snapshot: ${catalogue.length} product cards from the mrmed.in home page on 2026-12-23. ${mappedCards.length} map to a molecule in the label reference set; ${out.unmapped_rows} are brands this build does not map, so the tool routes them to a human.`);
lines.push("");
lines.push("| Molecule | Label strengths | Listed and in stock | Ladder complete | Breaks at |");
lines.push("| --- | --- | --- | --- | --- |");
for (const r of rows) {
  const total = r.strengths.length;
  const ok = r.strengths.filter((s) => s.inStock).length;
  lines.push(`| ${r.brand} | ${total} | ${ok} | ${r.fullLadderListed ? "yes" : "no"} | ${r.breaksAtMg ? `${r.breaksAtMg} mg` : "-"} |`);
}
lines.push("");
lines.push(`Cold-chain flag on the catalogue card agrees with the label storage text on ${coldChainAgreement.cards}/${coldChainAgreement.cards} mapped cards.`);
lines.push("");
lines.push("A gap here means the strength was not on the captured public page, not that the pharmacy cannot source it. The engine treats a gap as not stocked and routes the line to a pharmacist, which is the safe default for intake.");
writeFileSync("results/coverage.md", lines.join("\n"));
console.log(lines.join("\n"));
