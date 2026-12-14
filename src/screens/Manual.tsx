import { useState } from "react";
import { FACTORIES, MATRICULE_VOWELS, MAX_CELLS, MAX_SEALS, YEAR_MAX, YEAR_MIN } from "../core/bomb";
import { parseCode } from "../core/seed";
import { moduleRules } from "../core/bomb";
import { MANUAL_SECTIONS } from "../modules/manualRegistry";
import type { GameCode } from "../core/types";

function CodeEntry({ onOpen, onBack }: { onOpen(g: GameCode): void; onBack(): void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const g = parseCode(value);
    if (!g) {
      setError("✕ Code invalide. Format attendu : 4 caractères, un tiret, 2 chiffres (ex. K7RX-30).");
      return;
    }
    onOpen(g);
  };
  return (
    <main className="menu">
      <form className="menu-card" onSubmit={submit}>
        <p className="menu-kicker">EXPERT · ACCÈS AU MANUEL</p>
        <h2>Code de la partie</h2>
        <p className="hint">Le Démineur te dicte le code affiché sur son écran.</p>
        <input
          className="code-input"
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            setError(null);
          }}
          placeholder="K7RX-30"
          maxLength={9}
          aria-label="Code de la partie"
        />
        {error && <p className="error">{error}</p>}
        <div className="menu-actions row">
          <button type="button" className="btn" onClick={onBack}>
            ← Retour
          </button>
          <button type="submit" className="btn btn-primary">
            Ouvrir le manuel
          </button>
        </div>
      </form>
    </main>
  );
}

function ManualDocument({ game, onClose }: { game: GameCode; onClose(): void }) {
  return (
    <div className="manual-screen">
      <nav className="manual-toc">
        <p className="toc-title">SOMMAIRE</p>
        <a href="#identification">1. Identification de la caisse</a>
        <a href="#modules">2. Modules</a>
        {MANUAL_SECTIONS.map(({ logic }, i) => (
          <a key={logic.id} href={`#module-${logic.id}`} className="toc-sub">
            2.{i + 1} {logic.name}
          </a>
        ))}
        <a href="#parasites">3. Modules parasites</a>
        <hr />
        <p className="toc-meta">
          Partie <strong>{game.code}</strong>
          <br />
          Niveau : {game.difficulty.label}
          <br />
          Règles : {game.fixedManual ? "manuel fixe" : "propres à cette partie"}
        </p>
        <button className="btn btn-small" onClick={onClose}>
          Changer de code
        </button>
      </nav>

      <article className="paper">
        <header className="paper-header">
          <p>ÉTAT-MAJOR DU DÉMINAGE — SECTION D</p>
          <h1>Manuel de terrain</h1>
          <p>Neutralisation des engins piégés · Édition 1974 · Réf. {game.code}</p>
          <span className="stamp">CONFIDENTIEL</span>
        </header>

        <section id="identification">
          <h2>1. Identification de la caisse</h2>
          <p>
            Avant toute intervention, faites relever par le démineur les marquages extérieurs. La plupart des procédures en dépendent.
            Ne lui communiquez <em>jamais</em> une procédure sans avoir vérifié les marquages concernés.
          </p>
          <table>
            <thead>
              <tr>
                <th>Marquage</th>
                <th>Emplacement</th>
                <th>À relever</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Matricule</td>
                <td>Peint au pochoir sur le dessus, précédé de « MATR. »</td>
                <td>
                  6 caractères. Le dernier est toujours un chiffre. Les lettres O et I ne sont jamais utilisées. Voyelles au sens du présent
                  manuel : {[...MATRICULE_VOWELS].join(", ")}.
                </td>
              </tr>
              <tr>
                <td>Cellules d'alimentation</td>
                <td>Flanc gauche (vu de face), sous la poignée</td>
                <td>Nombre de cellules : 0 à {MAX_CELLS}.</td>
              </tr>
              <tr>
                <td>Plombs de sécurité</td>
                <td>Flanc droit, en bas</td>
                <td>
                  0 à {MAX_SEALS} plombs. Pour chacun : le numéro gravé, et s'il est <strong>intact</strong> (fil continu, plomb droit) ou{" "}
                  <strong>cassé</strong> (fil coupé, plomb pendant).
                </td>
              </tr>
              <tr>
                <td>Plaque de fabrication</td>
                <td>Flanc droit, au centre</td>
                <td>
                  Usine d'origine ({FACTORIES.join(", ")}) et année ({YEAR_MIN}-{YEAR_MAX}).
                </td>
              </tr>
            </tbody>
          </table>
          <p className="pencil">Toujours faire épeler le matricule. Toujours. — L.</p>
          <h3>Minuterie et erreurs</h3>
          <p>
            La minuterie occupe l'emplacement en haut à gauche de la face avant. Sous les chiffres, les témoins d'erreur s'allument d'une croix
            (✕). Chaque erreur accélère la minuterie. À ce niveau, la {game.difficulty.maxStrikes}e erreur déclenche la charge.
          </p>
          <p>
            Au-delà de cinq modules, la caisse en porte aussi sur sa face arrière. Les emplacements inutilisés sont fermés par un obturateur.
          </p>
        </section>

        <section id="modules">
          <h2>2. Modules</h2>
          <p>
            Chaque module se reconnaît à sa description. Une même caisse peut porter plusieurs exemplaires d'un module : la même procédure
            s'applique à chacun. Un module neutralisé affiche ✓ dans son coin supérieur droit.
          </p>
          {MANUAL_SECTIONS.map(({ logic, ManualView }, i) => (
            <section key={logic.id} id={`module-${logic.id}`} className="module-section">
              <h3>
                2.{i + 1} {logic.name} <span className="stars">{"★".repeat(logic.stars)}</span>
              </h3>
              <ManualView rules={moduleRules(game, logic.id)} />
            </section>
          ))}
          <p className="placeholder">[Autres modules : à venir.]</p>
        </section>

        <section id="parasites">
          <h2>3. Modules parasites</h2>
          <p className="placeholder">[Procédures à venir.]</p>
        </section>
      </article>
    </div>
  );
}

export function Manual({ onBack }: { onBack(): void }) {
  const [game, setGame] = useState<GameCode | null>(null);
  return game ? <ManualDocument game={game} onClose={() => setGame(null)} /> : <CodeEntry onOpen={setGame} onBack={onBack} />;
}
