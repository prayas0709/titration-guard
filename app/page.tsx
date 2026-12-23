import { readFileSync } from "node:fs";
import path from "node:path";
import Checker from "./Checker";
import type { CatalogueRow, Molecule } from "../src/engine";

export const dynamic = "force-static";

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as T;
}

export default function Page() {
  const molecules = readJson<{ molecules: Molecule[] }>("data/titration.json").molecules;
  const catalogue = readJson<{ rows: CatalogueRow[] }>("data/catalogue.json").rows;
  const results = readJson<{
    cases: number;
    passed: number;
    accuracy_pct: number;
    plan_pct: number;
    price_pct: number;
    silent_wrong_plans: number;
    run_at: string;
    node: string;
    property_sweep: { cases: number; disagreements: number };
    by_class: Record<string, { total: number; passed: number }>;
  }>("results/results.json");
  const coverage = readJson<{
    catalogue_rows: number;
    mapped_rows: number;
    unmapped_rows: number;
    molecules: { brand: string; strengths: { strengthMg: number; inStock: boolean }[]; fullLadderListed: boolean; breaksAtMg: number | null }[];
  }>("results/coverage.json");

  const totalPens = molecules.reduce((a, m) => a + m.steps.length, 0);

  return (
    <main>
      <header className="hero">
        <div className="wrap">
          <div className="eyebrow">Intake tooling for a specialty pharmacy</div>
          <h1>Titration guard</h1>
          <p className="lede">
            A dose-titration injectable is ordered in <em>strengths</em>, not in doses. A course that escalates from 2.5 mg
            to 10 mg is four different pens across sixteen weeks, and a course shorter than the label allows is not a
            course at all. This reads the line as the intake desk typed it, builds the dispense plan the label
            actually supports, prices it against a catalogue snapshot, and sends anything it cannot prove to a
            pharmacist.
          </p>
          <div className="stats">
            <div>
              <span className="n">{results.passed}/{results.cases}</span>
              <span className="l">intake cases matched the expected decision and plan</span>
            </div>
            <div>
              <span className="n">{results.silent_wrong_plans}</span>
              <span className="l">plans marked ready to dispatch while being wrong</span>
            </div>
            <div>
              <span className="n">{results.property_sweep.cases - results.property_sweep.disagreements}/{results.property_sweep.cases}</span>
              <span className="l">randomised courses where the pen arithmetic agreed with a day-by-day simulation</span>
            </div>
            <div>
              <span className="n">{molecules.length}</span>
              <span className="l">molecules, {totalPens} labelled strengths, every schedule quoted from the label</span>
            </div>
          </div>
          <p className="fine">
            Numbers are from the committed run on Node {results.node.replace("v", "")} at {results.run_at}. The cases are
            generated from the same label schedules the engine uses, so this measures that the engine agrees with its
            own specification, not that the transcription is clinically right. A pharmacist still signs every line.
          </p>
        </div>
      </header>

      <div className="wrap">
        <Checker molecules={molecules} catalogue={catalogue} />
      </div>

      <section className="wrap block">
        <h2>What the cases cover</h2>
        <div className="grid2">
          <table className="plain">
            <thead>
              <tr>
                <th>Case class</th>
                <th>Cases</th>
                <th>Passed</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(results.by_class).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td className="num">{v.total}</td>
                  <td className="num">
                    {v.passed}/{v.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="notes">
            <p>
              <strong>boundary</strong> cases sit exactly on the label minimum and one week under it, which is where
              off-by-one errors live. <strong>stock-gap</strong> cases come from the real catalogue: the engine must
              refuse to fill a gap with a different strength.
            </p>
            <p>
              Every plan that leaves the engine is priced from the captured catalogue, so a line that cannot be
              sourced is visible as a missing price rather than a plausible-looking total.
            </p>
          </div>
        </div>
      </section>

      <section className="wrap block">
        <h2>Coverage against a real storefront</h2>
        <p className="sub">
          {coverage.catalogue_rows} product cards captured from the mrmed.in home page on 23 Dec 2026. {coverage.mapped_rows} map
          to a molecule in the label set; {coverage.unmapped_rows} are brands this build does not map, so the tool routes
          them to a human instead of guessing.
        </p>
        <table className="plain">
          <thead>
            <tr>
              <th>Molecule</th>
              <th>Labelled strengths</th>
              <th>Listed and in stock</th>
              <th>Ladder complete</th>
              <th>Breaks at</th>
            </tr>
          </thead>
          <tbody>
            {coverage.molecules.map((m) => (
              <tr key={m.brand}>
                <td>{m.brand}</td>
                <td className="num">{m.strengths.length}</td>
                <td className="num">
                  {m.strengths.filter((s) => s.inStock).length}
                </td>
                <td>{m.fullLadderListed ? "yes" : "no"}</td>
                <td className="num">{m.breaksAtMg ? `${m.breaksAtMg} mg` : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="fine">
          A gap means the strength was not on the captured public page, not that the pharmacy cannot source it. The
          engine treats a gap as not stocked and routes the line to a pharmacist, which is the safe default for intake.
        </p>
      </section>

      <footer className="wrap">
        <p>
          Built by <a href="https://github.com/prayas0709">Prayas Mohanty</a>. Engine is plain TypeScript with no runtime
          dependencies; the page runs the same engine source the tests and the eval are built from. Label facts come from the
          public openFDA drug label API; the catalogue snapshot is public product cards. No patient data, no real
          prescriptions, nothing written to any pharmacy system.
        </p>
        <p>
          <a href="https://github.com/prayas0709/titration-guard">Source and README</a>
        </p>
      </footer>
    </main>
  );
}
