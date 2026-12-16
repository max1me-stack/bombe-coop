import type { ManualViewProps } from "../view";
import { NOTCHES, RISE_MS, type Pattern, type RadiationRules } from "./logic";

/** A bar drawn as on the bomb: handle at the top, teeth on the right, a notch = missing tooth. */
export function BarDrawing({ pattern, height = 64 }: { pattern: Pattern; height?: number }) {
  const seg = 10;
  const top = 10;
  return (
    <svg viewBox={`0 0 24 ${top + seg * NOTCHES + 2}`} height={height} className="bar-drawing" role="img" aria-label={`Barre : ${pattern.map((n) => (n ? "encoche" : "plein")).join(", ")}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="9" cy="5" r="3.5" />
        <path d={`M4 ${top} V${top + seg * NOTCHES} H14`} />
        <path d={`M4 ${top} H14`} />
        {pattern.map((notched, k) => {
          const y = top + k * seg;
          return notched ? (
            <path key={k} d={`M14 ${y} V${y + 2} H11 V${y + seg - 2} H14 V${y + seg}`} />
          ) : (
            <path key={k} d={`M14 ${y} H19 V${y + seg} H14`} fill="currentColor" fillOpacity="0.18" />
          );
        })}
        <path d={`M14 ${top + seg * NOTCHES} V${top + seg * NOTCHES}`} />
      </g>
    </svg>
  );
}

const describe = (p: Pattern) => p.map((n) => (n ? "E" : "P")).join(" ");

export function RadiationManualView({ rules }: ManualViewProps<RadiationRules>) {
  return (
    <>
      <p className="epigraph">« La charge contient une source. En cas de montée du rayonnement, insérer la barre d'absorption adaptée. »</p>
      <p>
        <strong>Reconnaître le module :</strong> un cadran RAYONNEMENT de 0 à 100 dont la zone 80-100 est hachurée, un compteur ISOTOPE à
        rouleaux, un râtelier de quatre barres d'absorption et un fourreau INSÉRER.
      </p>
      <h4>Fonctionnement</h4>
      <p>
        De temps en temps l'aiguille se met à monter, accompagnée d'un crépitement qui s'accélère, et le compteur ISOTOPE affiche un code à
        deux chiffres. Elle atteint 100 en {RISE_MS / 1000} secondes.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Relever le code ISOTOPE et chercher dans la table le motif de la barre à insérer.</li>
        <li>
          Lire chaque barre <strong>de la poignée vers le bas</strong>, cran par cran : <strong>E</strong> = encoche (dent absente),{" "}
          <strong>P</strong> = plein (dent présente).
        </li>
        <li>
          <strong>Barre usée :</strong> si la caisse ne porte <strong>aucune cellule d'alimentation</strong>, inverser le dernier cran du
          motif (E devient P, P devient E).
        </li>
        <li>Prendre la barre qui porte ce motif, puis cliquer le fourreau : l'aiguille redescend.</li>
      </ol>
      <p>
        <strong>Erreur :</strong> mauvaise barre (l'aiguille continue de monter) ou aiguille à 100. La barre revient au râtelier dans tous les
        cas.
      </p>
      <p className="boxed">Les numéros 1 à 4 du râtelier ne correspondent à rien. Seul le motif compte.</p>
      <h4>Table des isotopes</h4>
      <table className="iso-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Motif (poignée → bas)</th>
            <th>Barre</th>
          </tr>
        </thead>
        <tbody>
          {rules.table.map(({ code, pattern }) => (
            <tr key={code}>
              <td>{code}</td>
              <td className="iso-pattern">{describe(pattern)}</td>
              <td>
                <BarDrawing pattern={pattern} height={72} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pencil">Le dernier cran, toujours le dernier cran.</p>
    </>
  );
}
