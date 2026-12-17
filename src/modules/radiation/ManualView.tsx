import type { ManualViewProps } from "../view";
import { NOTCHES, RISE_MS, type Pattern, type RadiationRules } from "./logic";

/** A rod drawn as on the bomb: grip at the top, five sections, a groove (thin neck) = notch. */
export function BarDrawing({ pattern, height = 64 }: { pattern: Pattern; height?: number }) {
  const seg = 12;
  const top = 14;
  const cx = 10;
  return (
    <svg viewBox={`0 0 20 ${top + seg * NOTCHES + 4}`} height={height} className="bar-drawing" role="img" aria-label={`Barre : ${pattern.map((n) => (n ? "encoche" : "plein")).join(", ")}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.1">
        <circle cx={cx} cy="3.5" r="2.5" />
        <rect x={cx - 5} y="6" width="10" height="8" rx="2" fill="currentColor" fillOpacity="0.7" />
        {pattern.map((notched, k) => {
          const y = top + k * seg;
          return notched ? (
            <path key={k} d={`M${cx - 4} ${y} V${y + 2.5} L${cx - 2} ${y + 3.5} V${y + seg - 3.5} L${cx - 4} ${y + seg - 2.5} V${y + seg} M${cx + 4} ${y} V${y + 2.5} L${cx + 2} ${y + 3.5} V${y + seg - 3.5} L${cx + 4} ${y + seg - 2.5} V${y + seg}`} />
          ) : (
            <path key={k} d={`M${cx - 4} ${y} V${y + seg} M${cx + 4} ${y} V${y + seg}`} />
          );
        })}
        <path d={`M${cx - 4} ${top + seg * NOTCHES} Q${cx} ${top + seg * NOTCHES + 6} ${cx + 4} ${top + seg * NOTCHES}`} />
        {Array.from({ length: NOTCHES - 1 }, (_, k) => (
          <path key={`s${k}`} d={`M${cx - 4} ${top + (k + 1) * seg} H${cx + 4}`} strokeWidth="0.4" strokeDasharray="1 1" />
        ))}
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
        rouleaux, un râtelier de quatre barres d'absorption (tiges rondes à poignée noire, maintenues par un verrou) et un fourreau
        INSÉRER.
      </p>
      <h4>Fonctionnement</h4>
      <p>
        De temps en temps l'aiguille se met à monter, accompagnée d'un crépitement qui s'accélère, et le compteur ISOTOPE affiche un code à
        deux chiffres. Elle atteint 100 en {RISE_MS / 1000} secondes. Le verrou du râtelier se lève à ce moment : les barres ne
        peuvent être prises que pendant une alerte.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Relever le code ISOTOPE et chercher dans la table le motif de la barre à insérer.</li>
        <li>
          Lire chaque barre <strong>de la poignée vers le bas</strong>, section par section (5 sections) : <strong>E</strong> = encoche
          (gorge, la tige s'amincit), <strong>P</strong> = plein.
        </li>
        <li>
          <strong>Barre usée :</strong> si la caisse ne porte <strong>aucune cellule d'alimentation</strong>, inverser le dernier cran du
          motif (E devient P, P devient E). Les deux barres d'une même paire ne diffèrent souvent que par ce dernier cran.
        </li>
        <li>
          Prendre la barre qui porte ce motif, puis cliquer le fourreau. Bonne barre : elle reste enfoncée le temps que l'aiguille
          redescende, puis retourne au râtelier (elle resservira).
        </li>
      </ol>
      <p>
        <strong>Erreur :</strong> mauvaise barre (elle ressort aussitôt et l'aiguille continue de monter) ou aiguille à 100.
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
