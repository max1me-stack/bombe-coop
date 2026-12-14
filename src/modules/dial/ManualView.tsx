import type { ManualViewProps } from "../view";
import { CODE_NAMES, type DialRules } from "./logic";

export function DialManualView({ rules }: ManualViewProps<DialRules>) {
  const half = Math.ceil(CODE_NAMES.length / 2);
  const cols = [CODE_NAMES.slice(0, half), CODE_NAMES.slice(half)];
  return (
    <>
      <p className="epigraph">« Toute charge de la Section D peut être neutralisée à distance par appel du central. Composer le numéro exact. »</p>
      <p>
        <strong>Reconnaître le module :</strong> un cadran téléphonique rotatif, un combiné sur sa fourche, et une étiquette en relief portant un
        indicatif (un nom de code suivi d'un chiffre).
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>Décrocher le combiné.</li>
        <li>
          Composer un numéro de 4 chiffres :
          <ol type="a">
            <li>les 2 chiffres que l'annuaire du central donne pour le nom de code ;</li>
            <li>le chiffre de l'indicatif ;</li>
            <li>le dernier chiffre du matricule.</li>
          </ol>
        </li>
        <li>
          <strong>Si au moins un plomb de sécurité est cassé</strong>, composer ces 4 chiffres dans l'ordre inverse.
        </li>
        <li>Raccrocher : le numéro est transmis. Un numéro faux ou incomplet compte comme une erreur, et il faut recommencer.</li>
      </ol>
      <h4>Annuaire du central</h4>
      <div className="table-pair">
        {cols.map((col, i) => (
          <table key={i}>
            <thead>
              <tr>
                <th>Nom de code</th>
                <th>N°</th>
              </tr>
            </thead>
            <tbody>
              {col.map((n) => (
                <tr key={n}>
                  <td>{n}</td>
                  <td>{rules.directory[n]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className="pencil">Les noms se ressemblent. Fais-les ÉPELER.</p>
    </>
  );
}
