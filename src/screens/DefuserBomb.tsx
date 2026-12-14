import { useEffect, useRef, useState } from "react";
import { createGame, formatTime, solveModule, strike, tick, type GameState } from "../core/game";
import type { Bomb } from "../core/types";
import { BombScene } from "../three/BombScene";

const END_DELAY_MS = 1200;

export function DefuserBomb({ bomb, onEnd, onQuit }: { bomb: Bomb; onEnd(state: GameState): void; onQuit(): void }) {
  const [game, setGame] = useState<GameState>(() => createGame(bomb));
  const [selected, setSelected] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const prevStrikes = useRef(0);

  // Wall-clock loop: the core decides how fast the bomb timer runs.
  useEffect(() => {
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      setGame((g) => tick(g, dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Red flash on each strike.
  useEffect(() => {
    if (game.strikes > prevStrikes.current) setFlash((n) => n + 1);
    prevStrikes.current = game.strikes;
  }, [game.strikes]);

  useEffect(() => {
    if (game.status === "running") return;
    const t = setTimeout(() => onEnd(game), END_DELAY_MS);
    return () => clearTimeout(t);
  }, [game, onEnd]);

  const nextUnsolved = Array.from({ length: game.modulesTotal }, (_, i) => i).find((i) => !game.solved.has(i));
  const timeText = formatTime(game.timeLeftMs);

  return (
    <div className="bomb-screen">
      <BombScene
        bomb={bomb}
        timeText={timeText}
        strikes={game.strikes}
        maxStrikes={game.maxStrikes}
        solved={game.solved}
        selected={selected}
        onSelect={setSelected}
      />
      {flash > 0 && <div key={flash} className="strike-flash" aria-hidden />}
      {game.status !== "running" && (
        <div className={`end-banner ${game.status}`}>{game.status === "defused" ? "✓ DÉSAMORCÉE" : "✕ EXPLOSION"}</div>
      )}
      <header className="hud">
        <span className="hud-code">
          Partie <strong>{bomb.game.code}</strong> · {bomb.game.difficulty.label}
        </span>
        <span className="hud-help">Glisser : tourner la caisse · Molette : distance · Clic sur un module : zoomer · Clic dans le vide ou Échap : vue d'ensemble</span>
        <span className="hud-actions">
          {selected && (
            <button className="btn btn-small" onClick={() => setSelected(null)}>
              Vue d'ensemble
            </button>
          )}
          <button className="btn btn-small" onClick={onQuit}>
            Abandonner
          </button>
        </span>
      </header>
      {import.meta.env.DEV && (
        <aside className="debug">
          <strong>Test (dev)</strong>
          <button className="btn btn-small" onClick={() => setGame((g) => strike(g, nextUnsolved))}>
            ✕ Simuler une erreur
          </button>
          <button className="btn btn-small" disabled={nextUnsolved === undefined} onClick={() => nextUnsolved !== undefined && setGame((g) => solveModule(g, nextUnsolved))}>
            ✓ Résoudre le module {nextUnsolved !== undefined ? nextUnsolved + 1 : "—"}
          </button>
        </aside>
      )}
    </div>
  );
}
