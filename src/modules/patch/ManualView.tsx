import type { ManualViewProps } from "../view";
import { STATIONS, TRANCHES, type PatchRules, type Station } from "./logic";

export function PatchManualView({ rules }: ManualViewProps<PatchRules>) {
  const pairs: Array<[Station, Station]> = [];
  for (const s of STATIONS) {
    const b = rules.backup[s];
    if (!pairs.some(([a, c]) => a === b && c === s)) pairs.push([s, b]);
  }
  return (
    <>
      <p className="epigraph">« Avant tout désarmement, rétablir le plan de liaisons de la caisse. »</p>
      <p>
        <strong>Reconnaître le module :</strong> une planche à jacks avec une rangée ORIGINE et une rangée DESTINATION, chaque jack au-dessus
        d'une plaque gravée d'un nom de poste ; trois cordons numérotés 1, 2, 3 sur leur bague ; un levier ÉTABLIR.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Choisir la ligne du plan selon le <strong>1er caractère du matricule</strong>.</li>
        <li>Le cordon n° N réalise la liaison N : une fiche dans le jack ORIGINE, l'autre dans le jack DESTINATION. La couleur des cordons ne compte pas.</li>
        <li>
          Un jack dont la plaque est <strong>barrée au crayon</strong> est hors service : utiliser à sa place le poste de secours (table ci-dessous),
          qui se trouve sur la même rangée.
        </li>
        <li>
          <strong>Si au moins un plomb de sécurité est cassé</strong>, la liaison 3 n'est pas établie : le cordon 3 doit rester débranché.
        </li>
        <li>Les cordons déjà branchés au départ ne sont pas fiables : tout vérifier. Abaisser ÉTABLIR pour valider ; un brassage faux est une erreur.</li>
      </ol>
      <h4>Plan de liaisons</h4>
      <table>
        <thead>
          <tr>
            <th>1er caractère</th>
            <th>Liaison 1</th>
            <th>Liaison 2</th>
            <th>Liaison 3</th>
          </tr>
        </thead>
        <tbody>
          {TRANCHES.map((t, i) => (
            <tr key={t}>
              <td>{t}</td>
              {(rules.plans[i] ?? []).map((l, j) => (
                <td key={j}>
                  {l.origin} → {l.dest}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h4>Postes de secours</h4>
      <table>
        <tbody>
          {pairs.map(([a, b]) => (
            <tr key={a}>
              <td>{a}</td>
              <td>⇄</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
