# Titration guard

Intake and fulfilment checks for dose-titration injectables in an online pharmacy.

A titration drug is ordered in **strengths**, not in doses. A course that escalates from 2.5 mg to 10 mg over sixteen weeks is four different pens, and a course shorter than the label allows is not a course at all. Get that wrong in an online pharmacy and it costs real money and a real patient delay: a cold-chain pen returned at ₹17,000, or a patient who spends four weeks on a dose they should have left after four days.

This tool reads the line the way an intake desk types it, builds the dispense plan the drug label actually supports, prices it against a catalogue snapshot, and routes anything it cannot prove to a pharmacist instead of guessing.

```
Wegovy to 1.7mg, 16 weeks
  → dispatch · 4 strengths · 16 pens · ₹121,076
     0.25 mg 4 wk × 4 pens = ₹19,244 · 0.5 mg 4 wk × 4 pens = ₹27,540
     1 mg 4 wk × 4 pens = ₹30,940 · 1.7 mg 4 wk × 4 pens = ₹43,352
     cold chain on every pen, in-use window starts on first use

Mounjaro to 15mg, 8 weeks
  → blocked · 8 weeks is shorter than the 21 weeks the label needs for that escalation
     (2.5 → 5 → 7.5 → 10 → 12.5 → 15, each held for at least 4 weeks)

Mounjaro to 10mg, 16 weeks
  → needs stock decision · the plan is right (2.5 → 5 → 7.5 → 10, one pen each) but 5 mg is not on
     the captured catalogue page, so the escalation breaks at week 4. The engine will not fill the
     gap with a different strength, and the order has no total because one line has no price.

Humira 40mg, 12 weeks
  → needs a pharmacist · no molecule in the reference set matches this line
```

## Why this shape

A specialty pharmacy's intake desk makes three decisions per line, and each one can be wrong in an expensive way:

1. **Does the label allow this course?** Escalation ladders have minimum holds per strength. A prescriber can write anything; the dispense plan still has to be label-conformant or refused.
2. **How many pens, of which strengths?** A KwikPen holds four weekly doses, a single-dose pen holds one, a daily pen is also capped by its in-use window. Getting this wrong is either a shortfall or cold-chain stock that expires on the shelf.
3. **Can this catalogue actually fill it?** If a strength in the ladder is missing, the escalation breaks mid-course. Filling the gap with a nearby strength is the dangerous move, so the engine refuses.

All three are deterministic rules over published label facts. That is the kind of thing that belongs in code with tests, not in a spreadsheet and a pharmacist's memory.

## How it works

```
src/engine/parse.ts      one intake line → molecule, strength, target, weeks, pens, issues
src/engine/plan.ts       label ladder → weeks per strength → pens per strength (dose count and in-use window)
src/engine/evaluate.ts   label checks, catalogue checks, cold chain, price, decision
```

- **Label facts are the source of truth.** `scripts/fetch-reference.mjs` pulls the public openFDA drug label for each molecule (keyless, no auth) and keeps a committed snapshot in `data/reference.json`, including the storage sentence it extracts mechanically for the cold-chain check.
- **Schedules are transcribed, quoted.** `scripts/build-data.mjs` holds the escalation ladder for each molecule with the label's own dosing sentence attached. Every plan step can be traced back to that quote, which the demo shows under each finding.
- **A gap is never filled.** A strength that is not in the catalogue, a drug that is not in the reference set, a line with no duration: each one becomes a finding and a pharmacist's queue, not a plausible guess.

## Measured

Run on Node 22.23.5, committed in `results/results.json`:

| What | Result |
| --- | --- |
| Intake cases with the expected decision, plan and price | **188/188 (100%)** |
| Plans marked ready to dispatch while being wrong | **0** |
| Randomised courses where the pen arithmetic matched a day-by-day simulation | **2000/2000** |
| Unit tests | **23 passing** |

| Case class | Cases | Passed |
| --- | --- | --- |
| titration | 63 | 63 |
| fixed strength | 54 | 54 |
| boundary (exactly the label minimum, and one week under) | 42 | 42 |
| infeasible duration | 6 | 6 |
| off-label strength | 6 | 6 |
| stock gap | 5 | 5 |
| pen count | 6 | 6 |
| missing strength / missing duration / unknown drug | 6 | 6 |

**These numbers are flattering, and here is exactly how.** The cases are generated from the same label schedules the engine uses, so 188/188 measures that the engine agrees with its own specification. It is a regression suite, not an independent benchmark, and it says nothing about whether the transcription of a label into `data/titration.json` is right. The 2000-course sweep is a genuine cross-check of the arithmetic only, because the expected pen counts come from a day-by-day simulation written separately from the engine's closed-form formula. Clinical correctness rests on the label quotes, and a pharmacist has to check those.

## Coverage against a real storefront

The catalogue snapshot is 31 product cards captured from the mrmed.in home page on 23 Dec 2026, with prices, stock flags and cold-chain badges as published. It is a snapshot of a public page, not an integration.

| Molecule | Labelled strengths | Listed and in stock | Ladder complete |
| --- | --- | --- | --- |
| Wegovy | 5 | 5 | yes |
| Mounjaro | 6 | 3 | no, breaks at 5 mg |
| Ozempic | 4 | 3 | no, breaks at 2 mg |
| Victoza | 3 | 0 | not listed on the captured page |
| Saxenda | 5 | 0 | not listed on the captured page |
| Trulicity | 4 | 0 | not listed on the captured page |

Cold-chain flag on the card agrees with the label storage text on 11/11 mapped cards. Of the 31 cards, 20 are brands this build does not map to a molecule (mostly Indian brand names), so those lines go to a pharmacist. Mapping a real catalogue is a data task for the pharmacy, not a code task, and the tool is deliberately built to be useless-but-safe until that mapping exists.

A gap above means the strength was not on the captured public page, not that the pharmacy cannot source it.

## Honest limits

- **Six molecules.** Mounjaro, Wegovy, Ozempic, Victoza, Saxenda, Trulicity. That is the whole reference set.
- **Schedules are hand-transcribed** from the label text into `data/titration.json`, with the quote attached. A pharmacist must verify each one before this is used on a real prescription.
- **The parser is narrow on purpose.** It reads `<brand> to <target>mg, <n> weeks`, `<brand> <strength>mg, <n> weeks` and `<brand> <strength>mg x <n> pens`. Anything else is a parse issue and goes to a human. It does not read a photographed prescription, a scanned PDF, or a doctor's abbreviations.
- **Not wired to anything.** No pharmacy system, no inventory API, no auth, no patient data. The catalogue is a file.
- **No AWS deployment.** The engine is plain TypeScript with no runtime dependencies and would run unchanged in a Lambda or a route handler, but nothing was deployed there and no cloud service was used. The demo is a static export.
- **The clinical judgement is not automated.** Whether a patient should escalate at all is the prescriber's call; the tool only refuses plans the label does not allow.
- **Never validated against real dispensing records.** It was checked against label text and a public catalogue page, nothing else.

## Run it

```bash
npm install
npm test          # 23 unit tests
npm run eval      # rebuild cases, run the 188-case suite and the 2000-course sweep
npm run coverage  # catalogue coverage against the label ladders
npm run demo      # build the static page into docs/
npm run refresh   # re-pull the openFDA label snapshot and rebuild the data files
```

The demo page runs the same engine source the tests run: `app/Checker.tsx` imports `src/engine`, the tests import the compiled `dist/` build of it, and the static export ships that code to the browser, so what you type is evaluated locally with no server call.

Stack: React 19, Next.js 15 (static export), TypeScript. Label data from the public [openFDA drug label API](https://open.fda.gov/apis/drug/label/).

## Licence

MIT. See `LICENSE`.
