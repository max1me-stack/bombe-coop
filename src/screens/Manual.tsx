import { useState, type ReactNode } from "react";
import { Rng } from "../core/rng";
import { grungeMask, paperTexture } from "../manual/paper";
import { ExpertBar } from "../net/ExpertBar";
import { FACTORIES, MATRICULE_VOWELS, MAX_CELLS, MAX_SEALS, YEAR_MAX, YEAR_MIN } from "../core/bomb";
import { parseCode } from "../core/seed";
import { moduleRules } from "../core/bomb";
import { MANUAL_SECTIONS, NEEDY_SECTIONS } from "../modules/manualRegistry";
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
        <div className="code-actions">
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

/** One typed sheet of the manual: running header, punch holes, page number. */
function Sheet({ page, total, code, stain, children }: { page: number; total: number; code: string; stain?: boolean; children: ReactNode }) {
  const tilt = (new Rng(`${code}-sheet-${page}`).next() - 0.5) * 0.5;
  return (
    <article className={`paper${stain ? " stained" : ""}`} style={{ transform: `rotate(${tilt}deg)` }}>
      <div className="running-head">
        <span>SECTION D · MANUEL DE TERRAIN · RÉF. {code}</span>
        <span>DIFFUSION RESTREINTE</span>
      </div>
      <span className="punch punch-top" />
      <span className="punch punch-bottom" />
      {children}
      <div className="folio">
        — {page} / {total} —
      </div>
    </article>
  );
}

function Stamp({ children, className, tone = "red" }: { children: ReactNode; className: string; tone?: "red" | "blue" }) {
  return <span className={`stamp stamp-${tone} ${className}`}>{children}</span>;
}

/** Copy number printed on the cover, derived from the game code. */
const copyNumber = (code: string) => String(new Rng(`${code}-copy`).int(1, 40)).padStart(2, "0");

function ManualDocument({ game, onClose }: { game: GameCode; onClose(): void }) {
  const total = MANUAL_SECTIONS.length + 1 + NEEDY_SECTIONS.length;
  const stainAt = new Rng(`${game.code}-stain`).int(0, MANUAL_SECTIONS.length - 1);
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
        {NEEDY_SECTIONS.map(({ logic }, i) => (
          <a key={logic.id} href={`#module-${logic.id}`} className="toc-sub">
            3.{i + 1} {logic.name}
          </a>
        ))}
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

      <div className="sheets" style={{ ["--paper-tex" as string]: `url(${paperTexture()})`, ["--grunge" as string]: `url(${grungeMask()})` }}>
        <ExpertBar code={game.code} />
        <Sheet page={1} total={total} code={game.code}>
          <header className="paper-header">
            <p>ÉTAT-MAJOR DU DÉMINAGE — SECTION D</p>
            <h1>Manuel de terrain</h1>
            <p>
              Neutralisation des engins piégés · Édition 1974 · Réf. {game.code}
            </p>
            <p className="copy-no">Exemplaire n° {copyNumber(game.code)} / 40</p>
            <Stamp className="stamp-cover">CONFIDENTIEL</Stamp>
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
              (✕). Chaque erreur accélère la minuterie. À ce niveau, la <span className="pencil-ring">{game.difficulty.maxStrikes}e erreur</span>{" "}
              déclenche la charge.
            </p>
            <p>
              Au-delà de cinq modules, la caisse en porte aussi sur sa face arrière. Les emplacements inutilisés sont fermés par un obturateur.
            </p>
            <p>
              Chaque module se reconnaît à sa description et à sa figure. Une même caisse peut porter plusieurs exemplaires d'un module : la
              même procédure s'applique à chacun. Un module neutralisé affiche ✓ dans son coin supérieur droit.
            </p>
          </section>
        </Sheet>

        {MANUAL_SECTIONS.map(({ logic, ManualView, Schematic }, i) => (
          <Sheet key={logic.id} page={i + 2} total={total} code={game.code} stain={i === stainAt}>
            <section id={`module-${logic.id}`} className="module-section">
              {i === 0 && <h2 id="modules">2. Modules</h2>}
              <h3>
                2.{i + 1} {logic.name} <span className="stars">{"★".repeat(logic.stars)}</span>
              </h3>
              <Schematic n={`2.${i + 1}`} />
              <ManualView rules={moduleRules(game, logic.id)} />
              {i === 1 && <p className="pencil">Les cordons déjà branchés : on vérifie AUSSI.</p>}
              {i === 2 && <p className="pencil">Additionner deux fois avant d'armer.</p>}
              <Stamp className="stamp-checked" tone="blue">
                VÉRIFIÉ
              </Stamp>
            </section>
          </Sheet>
        ))}

        {NEEDY_SECTIONS.map(({ logic, ManualView, Schematic }, i) => (
          <Sheet key={logic.id} page={MANUAL_SECTIONS.length + 2 + i} total={total} code={game.code}>
            <section id={`module-${logic.id}`} className="module-section">
              {i === 0 && (
                <>
                  <h2 id="parasites">3. Modules parasites</h2>
                  <p>
                    Un module parasite ne se neutralise jamais et n'a pas de témoin ✓. Il se réveille à intervalles irréguliers et doit être
                    calmé à temps, puis se rendort jusqu'au réveil suivant. Il n'empêche pas le désamorçage : la caisse est désamorcée quand
                    tous les autres modules sont neutralisés.
                  </p>
                </>
              )}
              <h3>
                3.{i + 1} {logic.name}
              </h3>
              <Schematic n={`3.${i + 1}`} />
              <ManualView rules={moduleRules(game, logic.id)} />
              <Stamp className="stamp-checked" tone="blue">
                VÉRIFIÉ
              </Stamp>
            </section>
          </Sheet>
        ))}
      </div>
    </div>
  );
}

/** Code given in the address (link shared by the Defuser): `?code=K7RX-30`. */
function codeFromUrl(): GameCode | null {
  const raw = new URLSearchParams(location.search).get("code");
  return raw ? parseCode(raw) : null;
}

export function Manual({ onBack }: { onBack(): void }) {
  const [game, setGame] = useState<GameCode | null>(codeFromUrl);
  return game ? <ManualDocument game={game} onClose={() => setGame(null)} /> : <CodeEntry onOpen={setGame} onBack={onBack} />;
}
