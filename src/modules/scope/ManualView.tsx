import type { ManualViewProps } from "../view";
import { FIGURES, figurePoint, type Figure, type ScopeRules } from "./logic";

/** One figure of the plate, drawn from the same curve as the screen. */
export function FigureDrawing({ figure, size = 92 }: { figure: Figure; size?: number }) {
  const pts = Array.from({ length: 241 }, (_, k) => figurePoint(figure, k / 240))
    .map(([x, y]) => `${(50 + x * 40).toFixed(1)},${(50 - y * 40).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <rect x="6" y="6" width="88" height="88" fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="2 2" opacity="0.6" />
      <path d="M50 6 V94 M6 50 H94" stroke="currentColor" strokeWidth="0.4" opacity="0.4" />
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ScopeManualView({ rules }: ManualViewProps<ScopeRules>) {
  return (
    <>
      <p className="epigraph">« Identifier la figure d'interférence, puis caler les deux voies de synchronisation. »</p>
      <p>
        <strong>Reconnaître le module :</strong> un écran rond quadrillé qui trace une courbe lumineuse ; deux commutateurs à six crans VOIE X et
        VOIE Y ; un bouton SYNCHRO.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Identifier la figure tracée sur la planche ci-dessous et relever son code.</li>
        <li>Lire le calage (X, Y) de ce code dans la table.</li>
        <li>
          <strong>Si le matricule contient une voyelle</strong>, inverser X et Y.
        </li>
        <li>Tourner VOIE X et VOIE Y sur ces crans, puis appuyer sur SYNCHRO. Un calage faux est une erreur.</li>
      </ol>
      <h4>Planche des figures</h4>
      <div className="figure-plate">
        {FIGURES.map((f, i) => (
          <div key={i} className="figure-cell">
            <FigureDrawing figure={f} />
            <span>L-{rules.codes[i]}</span>
          </div>
        ))}
      </div>
      <p className="pencil">Compter les bosses qui touchent le haut, puis la droite. Et dire si la courbe a des bouts libres !</p>
      <h4>Table de calage</h4>
      <div className="table-pair">
        {[0, 6].map((start) => (
          <table key={start}>
            <thead>
              <tr>
                <th>Code</th>
                <th>VOIE X</th>
                <th>VOIE Y</th>
              </tr>
            </thead>
            <tbody>
              {rules.calibration.slice(start, start + 6).map((c, i) => (
                <tr key={i}>
                  <td>L-{start + i + 1}</td>
                  <td>{c.x}</td>
                  <td>{c.y}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </>
  );
}
