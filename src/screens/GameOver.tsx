import { formatTime, type GameState } from "../core/game";
import type { Bomb } from "../core/types";

export function GameOver({ bomb, state, onReplay, onHome, overlay = false }: { bomb: Bomb; state: GameState; onReplay(): void; onHome(): void; overlay?: boolean }) {
  const won = state.status === "defused";
  const cause = state.cause === "time" ? "Temps écoulé" : state.cause === "strikes" ? "Trop d'erreurs" : null;
  return (
    <main className={overlay ? "menu menu-overlay" : "menu"}>
      <div className={`menu-card result ${won ? "won" : "lost"}`}>
        <p className="menu-kicker">RAPPORT D'INTERVENTION · {bomb.game.code}</p>
        <h1>{won ? "✓ Bombe désamorcée" : "✕ Explosion"}</h1>
        <dl className="report">
          <dt>Niveau</dt>
          <dd>{bomb.game.difficulty.label}</dd>
          <dt>Temps restant</dt>
          <dd>{formatTime(state.timeLeftMs)}</dd>
          <dt>Erreurs</dt>
          <dd>
            {state.strikes} / {state.maxStrikes}
          </dd>
          <dt>Modules résolus</dt>
          <dd>
            {state.solved.size} / {state.modulesTotal}
          </dd>
          {!won && cause && (
            <>
              <dt>Cause</dt>
              <dd>{cause}</dd>
            </>
          )}
          {!won && state.fatalModule !== undefined && (
            <>
              <dt>Module fatal</dt>
              <dd>Module {state.fatalModule + 1}</dd>
            </>
          )}
        </dl>
        <div className="menu-actions row">
          <button className="btn" onClick={onHome}>
            Accueil
          </button>
          <button className="btn btn-primary" onClick={onReplay}>
            Rejouer
          </button>
        </div>
      </div>
    </main>
  );
}
