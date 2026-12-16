import type { ManualViewProps } from "../view";
import { COLOUR_NAME, COLOURS, type HarnessRules } from "./logic";

export function HarnessManualView({ rules }: ManualViewProps<HarnessRules>) {
  return (
    <>
      <p className="epigraph">« Le faisceau relie la batterie aux amorces. Couper le conducteur de plus forte charge, et lui seul. »</p>
      <p>
        <strong>Reconnaître le module :</strong> deux barrettes à bornes, <strong>1 à 6</strong> à gauche et <strong>A à F</strong> à droite,
        reliées par 4 à 6 fils gainés de tissu. Chaque fil a une couleur principale et parfois une rayure (traceur) d'une seconde couleur. Les
        fils se croisent : les suivre un par un.
      </p>
      <h4>Code des couleurs de la Section D</h4>
      <table>
        <thead>
          <tr>
            {COLOURS.map((c) => (
              <th key={c}>{COLOUR_NAME[c]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {COLOURS.map((c) => (
              <td key={c}>{rules.value[c]}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <h4>Procédure</h4>
      <ol>
        <li>
          <strong>Charge d'un fil</strong> = valeur de la couleur principale × 2 + valeur de la rayure (0 sans rayure).
        </li>
        <li>
          Le fil désigné est celui de <strong>plus forte charge</strong>. À égalité, celui qui part de la plus petite borne de gauche.
        </li>
        <li>
          Si au moins un plomb est cassé : le fil de <strong>plus faible charge</strong> à la place (même règle d'égalité).
        </li>
        <li>
          <strong>Renvoi :</strong> si le fil désigné arrive sur une borne de droite dont la lettre figure dans le matricule, couper à la place
          le fil qui part de la <strong>borne occupée suivante</strong> en descendant (après la 6, on repart de la 1).
        </li>
      </ol>
      <p>
        <strong>Erreur :</strong> couper un autre fil. Le fil reste coupé et la procédure s'applique de nouveau aux fils restants.
      </p>
      <p className="pencil">Ne jamais couper sur la couleur seule : toujours vérifier les deux bornes.</p>
    </>
  );
}
