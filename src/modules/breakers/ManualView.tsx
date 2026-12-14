import { MAX_CELLS } from "../../core/info";
import type { ManualViewProps } from "../view";
import { CONSTRAINT_TEXT, OVERLOAD_AMPS, type BreakersRules } from "./logic";

export function BreakersManualView({ rules }: ManualViewProps<BreakersRules>) {
  return (
    <>
      <p className="epigraph">« Mettre le secteur à la charge réglementaire avant armement. Toute surcharge déclenche le disjonctage général. »</p>
      <p>
        <strong>Reconnaître le module :</strong> six disjoncteurs à levier, chacun au-dessus d'une plaque gravée de sa charge en ampères ; un
        ampèremètre gradué de 0 à 30 A ; un levier ARMER LE SECTEUR.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>
          Lire la <strong>charge cible</strong> dans la table ci-dessous (nombre de cellules d'alimentation × état des plombs).
        </li>
        <li>
          Enclencher (position <strong>I</strong>, levier en haut) les disjoncteurs dont la somme des charges égale la cible, et déclencher (
          <strong>O</strong>, levier en bas) tous les autres.
        </li>
        <li>
          Respecter la <strong>consigne du jour</strong>. Une seule combinaison convient.
        </li>
        <li>Abaisser ARMER LE SECTEUR. Une combinaison fausse est une erreur.</li>
      </ol>
      <p>
        <strong>Surcharge :</strong> si la charge dépasse {OVERLOAD_AMPS} A (zone hachurée), tous les disjoncteurs sautent en O et c'est une erreur.
        Déclencher d'abord, enclencher ensuite.
      </p>
      <h4>Charge cible (A)</h4>
      <table>
        <thead>
          <tr>
            <th>Cellules</th>
            <th>Aucun plomb cassé</th>
            <th>Au moins un plomb cassé</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: MAX_CELLS + 1 }, (_, cells) => (
            <tr key={cells}>
              <td>{cells}</td>
              <td>{rules.target[cells]?.[0]} A</td>
              <td>{rules.target[cells]?.[1]} A</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h4>Consigne du jour</h4>
      <p className="boxed">{CONSTRAINT_TEXT[rules.constraint]}</p>
    </>
  );
}
