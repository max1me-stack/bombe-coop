import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { moduleRules } from "../core/bomb";
import { createGame, formatTime, solveModule, strike, tick, type GameState } from "../core/game";
import type { ModuleResult } from "../core/module";
import type { Bomb } from "../core/types";
import { getLogic } from "../modules/logicRegistry";
import { BombScene } from "../three/BombScene";
import { EXPLOSION_S } from "../three/Explosion";
import { playExplosion } from "../audio/sfx";
import { LinkBadge } from "../net/LinkBadge";
import { defuserLine } from "../net/peer";
import { snapshotOf } from "../net/protocol";
import { useDefuserLink } from "../net/useDefuserLink";

const END_DELAY_MS = 1200;
/** After a loss, let the blast play out before the end screen. */
// The report comes up while the smoke is still settling.
const EXPLODED_DELAY_MS = EXPLOSION_S * 1000 * 0.5;

export function DefuserBomb({ bomb, onEnd, onQuit, reported = false }: { bomb: Bomb; onEnd(state: GameState): void; onQuit(): void; reported?: boolean }) {
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const [game, setGame] = useState<GameState>(() => createGame(bomb));
  const [selected, setSelected] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const prevStrikes = useRef(0);

  // Module states: a ref is the source of truth (actions apply synchronously), `version` re-renders.
  const states = useRef<unknown[]>([...bomb.moduleStates]);
  const [, setVersion] = useState(0);
  // The timer only runs once the bomb is fully drawn ("Mise sous tension" screen gone).
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const onReady = useCallback(() => {
    readyRef.current = true;
    setReady(true);
  }, []);
  const gameRef = useRef(game);
  gameRef.current = game;
  const lastFrame = useRef(performance.now());

  // Online sync: the Expert gets a fresh snapshot at each change and with every heartbeat.
  const link = useDefuserLink();
  const code = bomb.game.code;
  useEffect(() => {
    defuserLine.open(code);
    // Frames stop while this tab is hidden, so the game state is only as fresh as the last frame:
    // add the time elapsed since then, as the next frame will.
    defuserLine.send((seq) => snapshotOf(code, readyRef.current ? tick(gameRef.current, performance.now() - lastFrame.current) : gameRef.current, seq, readyRef.current));
  }, [code, ready, game.strikes, game.solved.size, game.status]);

  /** Module id of each regular module index. */
  const moduleIds = useMemo(() => {
    const ids: string[] = [];
    for (const s of bomb.slots) if (s.content.kind === "module" && !s.content.needy) ids[s.content.index] = s.content.moduleId;
    return ids;
  }, [bomb]);
  /** Module id of each needy module index. */
  const needyIds = useMemo(() => {
    const ids: string[] = [];
    for (const s of bomb.slots) if (s.content.kind === "module" && s.content.needy) ids[s.content.index] = s.content.moduleId;
    return ids;
  }, [bomb]);
  const needyStates = useRef<unknown[]>([...bomb.needyStates]);
  const rules = useMemo(() => {
    const cache = new Map<string, unknown>();
    for (const id of new Set([...moduleIds, ...needyIds])) cache.set(id, moduleRules(bomb.game, id));
    return cache;
  }, [bomb, moduleIds, needyIds]);

  /** Needy modules run on their own clock, only while the bomb is live. */
  const tickNeedy = useCallback(
    (dt: number) => {
      let strikes = 0;
      needyIds.forEach((id, i) => {
        const logic = getLogic(id);
        if (!logic.tick) return;
        const r = logic.tick(needyStates.current[i], dt, { info: bomb.info, rules: rules.get(id) });
        needyStates.current[i] = r.state;
        if (r.result === "strike") strikes++;
      });
      if (strikes) setGame((g) => Array.from({ length: strikes }).reduce<GameState>((acc) => strike(acc), g));
    },
    [bomb, needyIds, rules],
  );
  const tickNeedyRef = useRef(tickNeedy);
  tickNeedyRef.current = tickNeedy;

  const onNeedyAction = useCallback(
    (index: number, action: unknown) => {
      const id = needyIds[index];
      if (!id || gameRef.current.status !== "running") return;
      const r = getLogic(id).apply(needyStates.current[index], action, { info: bomb.info, rules: rules.get(id) });
      needyStates.current[index] = r.state;
      setVersion((v) => v + 1);
      if (r.result === "strike") setGame((g) => strike(g));
    },
    [bomb, needyIds, rules],
  );

  const dispatch = useCallback(
    (index: number, actions: unknown[]) => {
      const id = moduleIds[index];
      if (!id || gameRef.current.status !== "running" || gameRef.current.solved.has(index)) return;
      const logic = getLogic(id);
      const ctx = { info: bomb.info, rules: rules.get(id) };
      let state = states.current[index];
      const results: ModuleResult[] = [];
      for (const a of actions) {
        const r = logic.apply(state, a, ctx);
        state = r.state;
        results.push(r.result);
        if (r.result === "solved") break;
      }
      states.current[index] = state;
      setVersion((v) => v + 1);
      setGame((g) => results.reduce((acc, r) => (r === "strike" ? strike(acc, index) : r === "solved" ? solveModule(acc, index) : acc), g));
    },
    [bomb, moduleIds, rules],
  );
  const onModuleAction = useCallback((index: number, action: unknown) => dispatch(index, [action]), [dispatch]);

  // Wall-clock loop: the core decides how fast the bomb timer runs.
  useEffect(() => {
    let last = performance.now();
    lastFrame.current = last;
    let raf = 0;
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      lastFrame.current = now;
      if (readyRef.current) {
        if (gameRef.current.status === "running") tickNeedyRef.current(dt);
        setGame((g) => tick(g, dt));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Hatched red flash on each strike.
  useEffect(() => {
    // The strike that sets the bomb off gets the blast, not the red flash on top of it.
    if (game.strikes > prevStrikes.current && game.status !== "exploded") setFlash((n) => n + 1);
    prevStrikes.current = game.strikes;
  }, [game.strikes]);

  // The blast sound starts the moment the game is lost, before the 3D blast is even mounted.
  const boomed = useRef(false);
  useLayoutEffect(() => {
    if (game.status !== "exploded" || boomed.current) return;
    boomed.current = true;
    playExplosion();
  }, [game.status]);

  useEffect(() => {
    // Keyed on the status alone: later state updates must not push the end screen back.
    if (game.status === "running") return;
    const t = setTimeout(() => onEndRef.current(gameRef.current), game.status === "exploded" ? EXPLODED_DELAY_MS : END_DELAY_MS);
    return () => clearTimeout(t);
  }, [game.status]);

  const nextUnsolved = Array.from({ length: game.modulesTotal }, (_, i) => i).find((i) => !game.solved.has(i));
  const timeText = formatTime(game.timeLeftMs);

  const devSolve = () => {
    if (nextUnsolved === undefined) return;
    const id = moduleIds[nextUnsolved];
    if (!id) return;
    const logic = getLogic(id);
    dispatch(nextUnsolved, logic.solution(states.current[nextUnsolved], { info: bomb.info, rules: rules.get(id) }));
  };

  const devQuiet = () => {
    needyIds.forEach((id, i) => {
      for (const a of getLogic(id).solution(needyStates.current[i], { info: bomb.info, rules: rules.get(id) })) onNeedyAction(i, a);
    });
  };

  return (
    <div className={`bomb-screen${game.status === "exploded" ? " exploding" : ""}`}>
      <BombScene
        bomb={bomb}
        timeText={timeText}
        strikes={game.strikes}
        maxStrikes={game.maxStrikes}
        solved={game.solved}
        selected={selected}
        onSelect={setSelected}
        moduleStates={states.current}
        onModuleAction={onModuleAction}
        needyStates={needyStates.current}
        onNeedyAction={onNeedyAction}
        exploded={game.status === "exploded"}
        locked={game.status !== "running"}
        onReady={onReady}
      />
      <div className={`power-up${ready ? " done" : ""}`} aria-hidden={ready}>
        <span>Mise sous tension…</span>
      </div>
      {flash > 0 && <div key={flash} className="strike-flash" aria-hidden />}
      {/* On an explosion the blast itself says it all: straight on to the report afterwards. */}
      {game.status === "defused" && !reported && <div className="end-banner defused">✓ DÉSAMORCÉE</div>}
      <header className="hud">
        <span className="hud-code">
          Partie <strong>{bomb.game.code}</strong> · {bomb.game.difficulty.label} · {game.solved.size}/{game.modulesTotal} ✓
          <br />
          <LinkBadge state={link} role="defuser" />
        </span>
        <span className="hud-help">
          Glisser : tourner la caisse · Molette : distance · Clic sur un module : zoomer, puis agir · Clic dans le vide ou Échap : vue d'ensemble
        </span>
        <span className="hud-actions">
          {selected && (
            <button className="btn btn-small" onClick={() => setSelected(null)}>
              Vue d'ensemble
            </button>
          )}
          <button
            className="btn btn-small"
            onClick={() => {
              defuserLine.send((seq) => ({ ...snapshotOf(code, gameRef.current, seq, true), status: "aborted" }));
              defuserLine.close(800);
              onQuit();
            }}
          >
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
          <button className="btn btn-small" disabled={nextUnsolved === undefined} onClick={devSolve}>
            ✓ Résoudre le module {nextUnsolved !== undefined ? nextUnsolved + 1 : "—"}
          </button>
          {needyIds.length > 0 && (
            <button className="btn btn-small" onClick={devQuiet}>
              ◌ Calmer les parasites
            </button>
          )}
        </aside>
      )}
    </div>
  );
}
