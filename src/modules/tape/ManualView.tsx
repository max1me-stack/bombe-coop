import type { ManualViewProps } from "../view";
import { CHANNELS, patternOf, SYMBOLS, WORDS, type Row, type TapeRules } from "./logic";

/** A row of tape as printed in the manual: holes 1-5, small feed hole between 2 and 3. */
export function RowDrawing({ row }: { row: Row }) {
  const xs = [8, 22, 42, 56, 70];
  return (
    <svg viewBox="0 0 78 16" width="78" height="16" aria-label={row.map((h) => (h ? "trou" : "rien")).join(", ")}>
      {xs.slice(0, CHANNELS).map((x, i) => (
        <circle key={i} cx={x} cy="8" r="5" fill={row[i] ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" />
      ))}
      <circle cx="32" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

export function TapeManualView({ rules }: ManualViewProps<TapeRules>) {
  const symbols = [...SYMBOLS];
  const cols = [0, 8, 16, 24].map((s) => symbols.slice(s, s + 8));
  return (
    <>
      <p className="epigraph">« Les consignes de la charge sont inscrites sur bande à 5 canaux. Lire, puis perforer l'accusé de réception. »</p>
      <p>
        <strong>Reconnaître le module :</strong> une fenêtre qui montre une rangée de bande perforée à la fois, une manivelle, une flèche
        imprimée sur la bande (▲ ou ▼) ; en dessous, une perforatrice à 5 touches numérotées et une touche PERFORER.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Faire avancer la bande avec la manivelle : 5 rangées, puis un triangle « fin de bande ».</li>
        <li>Décoder chaque rangée avec le code D-5 : on obtient un mot de 5 lettres.</li>
        <li>
          <strong>Si la flèche est ▼</strong>, la bande est montée à l'envers : lire chaque rangée en miroir (trou 1 ↔ trou 5) et les
          rangées dans l'ordre inverse. Sur une bande à l'endroit, le petit trou d'entraînement est entre les trous 2 et 3.
        </li>
        <li>Chercher le mot dans la liste des consignes : elle donne un caractère.</li>
        <li>Enfoncer les touches du motif de ce caractère (toujours à l'endroit), puis PERFORER. Un motif faux est une erreur.</li>
      </ol>
      <h4>Code D-5</h4>
      <div className="code-grid">
        {cols.map((col, i) => (
          <table key={i}>
            <tbody>
              {col.map((ch) => (
                <tr key={ch}>
                  <td>
                    <strong>{ch}</strong>
                  </td>
                  <td>
                    <RowDrawing row={patternOf(rules.code[ch]!)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className="pencil">Trou 1 = du côté où il y a 2 trous avant le petit. Toujours vérifier le sens !</p>
      <h4>Liste des consignes</h4>
      <div className="table-pair">
        {[0, 10].map((s) => (
          <table key={s}>
            <thead>
              <tr>
                <th>Mot</th>
                <th>Caractère</th>
              </tr>
            </thead>
            <tbody>
              {WORDS.slice(s, s + 10).map((w) => (
                <tr key={w}>
                  <td>{w}</td>
                  <td>{rules.answers[w]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </>
  );
}
