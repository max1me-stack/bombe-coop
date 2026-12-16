import { MAX_CELLS } from "../../core/info";
import type { ManualViewProps } from "../view";
import { HEAD_NAME, type BarrelRules, type Head } from "./logic";

/** Head shapes as drawn in the manual (top view). */
export function HeadDrawing({ head, size = 34 }: { head: Head; size?: number }) {
  const c = 20;
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} role="img" aria-label={`tête ${HEAD_NAME[head]}`} className="head-drawing">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        {head === "round" && <circle cx={c} cy={c} r="14" />}
        {head === "hex" && <polygon points={Array.from({ length: 6 }, (_, i) => `${c + 15 * Math.cos((i * Math.PI) / 3)},${c + 15 * Math.sin((i * Math.PI) / 3)}`).join(" ")} />}
        {head === "notched" && (
          <path
            d={
              Array.from({ length: 24 }, (_, i) => {
                const r = i % 2 ? 11.5 : 15;
                const a = (i * Math.PI) / 12;
                return `${i ? "L" : "M"}${(c + r * Math.cos(a)).toFixed(1)} ${(c + r * Math.sin(a)).toFixed(1)}`;
              }).join(" ") + " Z"
            }
          />
        )}
        <circle cx={c} cy={c} r="4" />
      </g>
    </svg>
  );
}

export function BarrelManualView({ rules }: ManualViewProps<BarrelRules>) {
  return (
    <>
      <p className="epigraph">« Extraire les amorces actives, dans l'ordre de leur lot. Une extraction hors séquence déclenche l'amorce. »</p>
      <p>
        <strong>Reconnaître le module :</strong> un barillet d'acier à six chambres numérotées I à VI, une loupe d'extraction en haut et un
        levier EXTRAIRE. Chaque chambre contient un détonateur ou reste vide. Le numéro de lot (3 chiffres) n'est lisible que sous la loupe.
      </p>
      <h4>Têtes de détonateur</h4>
      <div className="figure-plate head-plate">
        {(["hex", "round", "notched"] as Head[]).map((h) => (
          <div key={h} className="figure-cell">
            <HeadDrawing head={h} />
            <span>{HEAD_NAME[h]}</span>
          </div>
        ))}
      </div>
      <h4>Procédure</h4>
      <ol>
        <li>
          Un détonateur est <strong>actif</strong> si sa tête a la <strong>forme active</strong> (table ci-dessous),{" "}
          <strong>ou</strong> si son lot se termine par le <strong>dernier chiffre du matricule</strong>, quelle que soit sa tête.
        </li>
        <li>
          Extraire tous les détonateurs actifs, par <strong>lot croissant</strong>.
        </li>
        <li>
          Si au moins un plomb est cassé : par lot <strong>décroissant</strong>.
        </li>
        <li>Ne jamais extraire un détonateur inactif.</li>
      </ol>
      <p>
        <strong>Erreur :</strong> extraire un inactif ou un actif hors séquence. Le détonateur sort quand même ; s'il était actif, la séquence
        continue avec le suivant.
      </p>
      <h4>Forme active</h4>
      <table>
        <thead>
          <tr>
            <th>Cellules</th>
            <th>Tête active</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: MAX_CELLS + 1 }, (_, cells) => {
            const h = rules.activeHead[cells]!;
            return (
              <tr key={cells}>
                <td>{cells}</td>
                <td className="head-cell">
                  <HeadDrawing head={h} size={22} /> {HEAD_NAME[h]}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="pencil">Fais-toi lire tous les lots avant la première extraction.</p>
    </>
  );
}
