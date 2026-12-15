import { useEffect, useMemo, useState } from "react";
import { LinkBadge } from "../net/LinkBadge";
import { defuserLine } from "../net/peer";
import { idleSnapshot } from "../net/protocol";
import { useDefuserLink } from "../net/useDefuserLink";
import { generateBomb } from "../core/bomb";
import { DIFFICULTIES } from "../core/difficulty";
import { generateCode } from "../core/seed";
import type { Bomb, DifficultyId } from "../core/types";

/** A link that opens the manual on this code directly (handy to send to a phone). */
function ExpertLink({ code }: { code: string }) {
  const url = `${location.origin}${location.pathname}?code=${code}`;
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [code]);
  return (
    <p className="expert-link">
      Ou envoie-lui ce lien : <code>{url}</code>{" "}
      <button
        type="button"
        className="btn btn-small"
        onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
      >
        {copied ? "✓ Copié" : "Copier le lien"}
      </button>
    </p>
  );
}

export function DefuserSetup({ onBack, onStart }: { onBack(): void; onStart(bomb: Bomb): void }) {
  const [difficultyId, setDifficultyId] = useState<DifficultyId>("recrue");
  const [fixedManual, setFixedManual] = useState(false);
  const [reroll, setReroll] = useState(0);
  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) ?? DIFFICULTIES[0]!;

  // A new code whenever the settings change (or on "Autre code").
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const game = useMemo(() => generateCode(difficulty, fixedManual), [difficulty, fixedManual, reroll]);

  // The line opens as soon as the code is shown, so the Expert can connect before the countdown.
  const link = useDefuserLink();
  useEffect(() => {
    defuserLine.open(game.code);
    defuserLine.send((seq) => idleSnapshot(game.code, seq, game.difficulty, "waiting"));
  }, [game]);

  return (
    <main className="menu">
      <div className="menu-card">
        <p className="menu-kicker">DÉMINEUR · PRÉPARATION</p>
        <h2>Niveau</h2>
        <div className="difficulty-grid" role="radiogroup">
          {DIFFICULTIES.map((d) => (
            <label key={d.id} className={`difficulty ${d.id === difficultyId ? "is-selected" : ""}`}>
              <input type="radio" name="difficulty" checked={d.id === difficultyId} onChange={() => setDifficultyId(d.id)} />
              <span className="difficulty-name">
                {d.id === difficultyId ? "▶ " : ""}
                {d.label}
              </span>
              <span className="difficulty-meta">
                {d.modules} modules · {d.needy} parasite{d.needy > 1 ? "s" : ""} · {Math.floor(d.timeSeconds / 60)}:
                {String(d.timeSeconds % 60).padStart(2, "0")} · {d.maxStrikes}e erreur fatale
              </span>
            </label>
          ))}
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={fixedManual} onChange={(e) => setFixedManual(e.target.checked)} />
          Manuel fixe (mêmes règles à chaque partie, pour s'entraîner)
        </label>

        <h2>Code à dicter à l'Expert</h2>
        <div className="code-box" aria-live="polite">
          {game.code}
        </div>
        <p className="hint">L'Expert ouvre « Je suis l'Expert » et saisit ce code. Lancez quand il est prêt.</p>
        <p className="link-line">
          <LinkBadge state={link} role="defuser" />
        </p>
        <ExpertLink code={game.code} />

        <div className="menu-actions row">
          <button className="btn" onClick={onBack}>
            ← Retour
          </button>
          <button className="btn" onClick={() => setReroll((n) => n + 1)}>
            Autre code
          </button>
          <button className="btn btn-primary" onClick={() => onStart(generateBomb(game))}>
            Lancer le compte à rebours
          </button>
        </div>
      </div>
    </main>
  );
}
