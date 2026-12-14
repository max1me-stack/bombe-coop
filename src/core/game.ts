import type { Bomb } from "./types";

export type GameStatus = "running" | "defused" | "exploded";

export interface GameState {
  /** Remaining time on the displayed timer, in ms. */
  timeLeftMs: number;
  strikes: number;
  maxStrikes: number;
  /** Number of regular modules to solve. */
  modulesTotal: number;
  solved: ReadonlySet<number>;
  status: GameStatus;
  /** Why the bomb exploded, when it did. */
  cause?: "time" | "strikes";
  /** Module index that caused the fatal strike, if any. */
  fatalModule?: number;
}

/** Timer speed after N strikes: ×1, ×1.25, ×1.5 (and stays at ×1.5). */
export function timerSpeed(strikes: number): number {
  if (strikes <= 0) return 1;
  if (strikes === 1) return 1.25;
  return 1.5;
}

export function createGame(bomb: Bomb): GameState {
  const d = bomb.game.difficulty;
  return {
    timeLeftMs: d.timeSeconds * 1000,
    strikes: 0,
    maxStrikes: d.maxStrikes,
    modulesTotal: d.modules,
    solved: new Set(),
    status: "running",
  };
}

/** Advances the timer by `realDtMs` of wall-clock time. */
export function tick(state: GameState, realDtMs: number): GameState {
  if (state.status !== "running" || realDtMs <= 0) return state;
  const timeLeftMs = state.timeLeftMs - realDtMs * timerSpeed(state.strikes);
  if (timeLeftMs <= 0) return { ...state, timeLeftMs: 0, status: "exploded", cause: "time" };
  return { ...state, timeLeftMs };
}

export function strike(state: GameState, moduleIndex?: number): GameState {
  if (state.status !== "running") return state;
  const strikes = state.strikes + 1;
  // Reaching maxStrikes explodes the bomb (3 → the 3rd error is fatal).
  if (strikes >= state.maxStrikes) {
    return { ...state, strikes, status: "exploded", cause: "strikes", fatalModule: moduleIndex };
  }
  return { ...state, strikes };
}

export function solveModule(state: GameState, moduleIndex: number): GameState {
  if (state.status !== "running" || state.solved.has(moduleIndex)) return state;
  const solved = new Set(state.solved);
  solved.add(moduleIndex);
  const status: GameStatus = solved.size >= state.modulesTotal ? "defused" : "running";
  return { ...state, solved, status };
}

/** "MM:SS" as shown on the timer tubes (rounded up, so 0:00 only at explosion). */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
