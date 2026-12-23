"use client";

import { useMemo, useState } from "react";
import { evaluateLine } from "../src/engine";
import type { CatalogueRow, Evaluation, Molecule } from "../src/engine";

const SAMPLES = [
  "Wegovy to 1.7mg, 16 weeks",
  "Mounjaro to 10mg, 16 weeks",
  "Mounjaro to 15mg, 8 weeks",
  "Ozempic 0.5mg, 8 weeks",
  "Humira 40mg, 12 weeks",
];

const DECISION_LABEL: Record<Evaluation["decision"], string> = {
  dispatch: "Ready to dispatch",
  substitute: "Needs stock decision",
  clarify: "Needs a pharmacist",
  block: "Blocked",
};

const inr = (n: number | null) => (n === null ? "price unavailable" : `₹${n.toLocaleString("en-IN")}`);

export default function Checker({ molecules, catalogue }: { molecules: Molecule[]; catalogue: CatalogueRow[] }) {
  const [text, setText] = useState(SAMPLES.join("\n"));
  const [submitted, setSubmitted] = useState<string | null>(SAMPLES.join("\n"));

  const lines = useMemo(() => (submitted ?? "").split("\n").map((l) => l.trim()).filter(Boolean), [submitted]);
  const results = useMemo(
    () => lines.map((line) => evaluateLine(line, { molecules, catalogue })),
    [lines, molecules, catalogue],
  );

  const counts = results.reduce(
    (a, r) => ({ ...a, [r.decision]: (a[r.decision] ?? 0) + 1 }),
    {} as Record<string, number>,
  );

  return (
    <section id="check" className="checker">
      <div className="panel">
        <div className="panel-head">
          <h2>Check an intake</h2>
          <span className="muted">One prescription line per row. Press check when you have edited them.</span>
        </div>
        <textarea
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          aria-label="Prescription lines"
        />
        <div className="panel-actions">
          <button className="primary" onClick={() => setSubmitted(text)}>
            Check intake
          </button>
          <button
            onClick={() => {
              setText(SAMPLES.join("\n"));
              setSubmitted(SAMPLES.join("\n"));
            }}
          >
            Reset to examples
          </button>
        </div>
        <p className="hint">
          Grammar the parser accepts: <code>&lt;brand&gt; to &lt;target&gt;mg, &lt;n&gt; weeks</code>,{" "}
          <code>&lt;brand&gt; &lt;strength&gt;mg, &lt;n&gt; weeks</code>, <code>&lt;brand&gt; &lt;strength&gt;mg x &lt;n&gt; pens</code>.
          Anything else is a parse issue, and a parse issue goes to a human.
        </p>
      </div>

      <div className="summary">
        {lines.length} line{lines.length === 1 ? "" : "s"} ·{" "}
        <strong>{counts.dispatch ?? 0}</strong> dispatchable ·{" "}
        <strong>{(counts.substitute ?? 0) + (counts.clarify ?? 0) + (counts.block ?? 0)}</strong> for a pharmacist
      </div>

      <div className="results">
        {results.map((r, i) => (
          <article key={i} className={`card decision-${r.decision}`}>
            <header>
              <div>
                <div className="raw">{r.raw}</div>
                <div className="molecule">
                  {r.moleculeId ? molecules.find((m) => m.id === r.moleculeId)?.brand : "unrecognised drug"}
                  {r.coldChain ? <span className="chip cold">cold chain</span> : null}
                </div>
              </div>
              <span className={`badge ${r.decision}`}>{DECISION_LABEL[r.decision]}</span>
            </header>

            {r.plan.length > 0 ? (
              <table className="plan">
                <thead>
                  <tr>
                    <th>Strength</th>
                    <th>Weeks</th>
                    <th>Pens</th>
                    <th>Line</th>
                  </tr>
                </thead>
                <tbody>
                  {r.plan.map((p, j) => (
                    <tr key={j} className={p.inStock ? "" : "nostock"}>
                      <td className="num">{p.strengthMg} mg</td>
                      <td className="num">{p.weeks}</td>
                      <td className="num">
                        {p.pens} <span className="muted">{p.device}</span>
                      </td>
                      <td className="num">{p.inStock ? inr(p.lineTotalInr) : "not listed"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Order total</td>
                    <td className="num">{inr(r.totalInr)}</td>
                  </tr>
                </tfoot>
              </table>
            ) : null}

            {r.requestedWeeks !== null && r.minimumWeeks !== null ? (
              <p className="weeks">
                {r.requestedWeeks} weeks requested, {r.minimumWeeks} weeks is the label minimum for this path.
              </p>
            ) : null}

            <ul className="findings">
              {r.findings.map((f, j) => (
                <li key={j} className={f.severity}>
                  <span className="code">{f.code}</span>
                  <span>{f.message}</span>
                  {f.labelQuote ? (
                    <details>
                      <summary>label text</summary>
                      <q>{f.labelQuote}</q>
                    </details>
                  ) : null}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
