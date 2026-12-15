import type { ManualViewProps } from "../view";
import { MONTHS, UNITS, type OrdersRules } from "./logic";

const MONTH_ABBR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function OrdersManualView({ rules }: ManualViewProps<OrdersRules>) {
  return (
    <>
      <p className="epigraph">« Aucune charge ne se désarme sans ordre authentique. Tamponner chaque ordre reçu. »</p>
      <p>
        <strong>Reconnaître le module :</strong> une fente d'où sort une feuille tapée à la machine (3 ordres l'un après l'autre) et deux
        tampons encreurs, APPROUVÉ et REJETÉ.
      </p>
      <h4>Procédure</h4>
      <p>
        Pour chaque ordre, faire tamponner <strong>APPROUVÉ</strong> s'il est authentique, <strong>REJETÉ</strong> sinon. Un mauvais tampon
        est une erreur : la feuille est détruite et un nouvel ordre sort à sa place.
      </p>
      <p>Un ordre est authentique si <strong>toutes</strong> les conditions suivantes sont remplies :</p>
      <ol>
        <li>
          Le matricule de l'ordre est <strong>identique</strong> à celui de la caisse. Les faussaires changent un seul caractère : 5 et S, 8
          et B, 2 et Z.
        </li>
        <li>L'unité émettrice est habilitée pour le <strong>mois</strong> de l'ordre (tableau ci-dessous).</li>
        <li>
          Le signataire figure dans la liste des officiers habilités, <strong>avec le bon grade</strong>.
        </li>
        <li>
          L'étoile du cachet rond a autant de branches que <strong>le nombre de cellules + 3</strong>.
        </li>
        <li>
          Si au moins un plomb est cassé, un ordre signé par un <strong>Commandant</strong> est toujours faux (procédure de compromission).
        </li>
        <li>
          Un ordre émis par l'arsenal de l'<strong>usine de la plaque de fabrication</strong> est toujours faux.
        </li>
      </ol>
      <p className="pencil">Une seule faute par faux, mais elle peut être n'importe où. Tout vérifier, dans l'ordre.</p>
      <h4>Unités habilitées par mois</h4>
      <div className="wide-table">
        <table className="month-table">
          <thead>
            <tr>
              <th>Unité</th>
              {MONTHS.map((m, i) => (
                <th key={m} title={m}>
                  {MONTH_ABBR[i]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {UNITS.map((u) => (
              <tr key={u}>
                <td>{u}</td>
                {rules.cleared.map((us, m) => (
                  <td key={m} className="mark">
                    {us.includes(u) ? "●" : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4>Officiers habilités à signer</h4>
      <div className="table-pair">
        {[0, 6].map((s) => (
          <table key={s}>
            <thead>
              <tr>
                <th>Nom</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {rules.officers.slice(s, s + 6).map((o) => (
                <tr key={o.name}>
                  <td>{o.name}</td>
                  <td>{o.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </>
  );
}
