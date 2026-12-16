import type { ManualViewProps } from "../view";
import { ANSWER_MS, type RadioRules } from "./logic";

export function RadioManualView({ rules }: ManualViewProps<RadioRules>) {
  return (
    <>
      <p className="epigraph">« Le central vérifie la présence de l'opérateur. Répondre à chaque appel d'authentification. »</p>
      <p>
        <strong>Reconnaître le module :</strong> un poste radio avec un haut-parleur grillagé, un voyant APPEL, un indicateur de signal, une
        petite bande de téléscripteur, un compteur DÉLAI à rouleaux et six touches à plaquette.
      </p>
      <h4>Fonctionnement</h4>
      <p>
        Le poste reste muet la plupart du temps. Lors d'un appel : grésillement et bip, le voyant clignote, l'aiguille monte, la bande imprime
        un <strong>défi</strong> de deux lettres (ex. <code>K-T</code>) et le compteur DÉLAI décompte {ANSWER_MS / 1000} secondes. Les six
        plaquettes affichent alors des mots, différents à chaque appel.
      </p>
      <h4>Procédure</h4>
      <ol>
        <li>
          Lire le défi : la première lettre donne la <strong>ligne</strong> (lettres de gauche), la seconde la <strong>colonne</strong>{" "}
          (lettres du haut).
        </li>
        <li>Appuyer sur la touche qui porte le mot de réponse, avant que DÉLAI n'atteigne 00.</li>
      </ol>
      <p>
        <strong>Erreur :</strong> mauvaise touche (l'appel continue) ou délai écoulé. Le poste se tait ensuite jusqu'au prochain appel.
      </p>
      <h4>Carnet d'authentification</h4>
      <table className="radio-book">
        <thead>
          <tr>
            <th aria-label="Première lettre en ligne, seconde lettre en colonne">·</th>
            {rules.letters.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rules.grid.map((row, r) => (
            <tr key={r}>
              <th>{rules.letters[r]}</th>
              {row.map((w) => (
                <td key={w}>{w}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pencil">Ligne d'abord, colonne ensuite. Pas l'inverse !</p>
    </>
  );
}
