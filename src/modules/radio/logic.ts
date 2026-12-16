import type { ModuleLogic } from "../../core/module";
import type { Rng } from "../../core/rng";

/**
 * Poste radio — needy. Every 60-90 s the central calls with a two-letter challenge (e.g. K-T) and
 * waits 40 s for the answer word, looked up in the authentication book. Six keys carry words.
 * A wrong key is a strike (the call goes on); no answer in time is a strike.
 */

export const KEYS = 6;
export const ANSWER_MS = 40_000;
export const FIRST_CALL_MS: [number, number] = [35_000, 50_000];
export const INTERVAL_MS: [number, number] = [60_000, 90_000];
/** Calls drawn in advance: far more than a game can use. */
const CALLS = 40;

/** Answer words (invented list, nature and field kit). */
export const WORDS = [
  "FALAISE", "ÉCHO", "GRANIT", "BRUME", "CORAIL", "ROCHER", "SILEX", "TORRENT",
  "GLACIER", "MARAIS", "BRUYÈRE", "CASCADE", "VOLCAN", "SÉQUOIA", "FOUGÈRE", "LICHEN",
  "ARGILE", "BASALTE", "CRATÈRE", "ESTUAIRE", "FJORD", "GEYSER", "LAGUNE", "MOUSSON",
  "OASIS", "PLATEAU", "RAVIN", "SAVANE", "TOUNDRA", "VALLON", "ZÉPHYR", "AVALANCHE",
  "BOUSSOLE", "CANTINE", "DRAPEAU", "ÉCLUSE", "FANION", "GOURDE", "HAMAC", "JUMELLE",
  "KÉPI", "LANTERNE", "MOUSQUET", "NAVIRE", "OBUS", "PÉRISCOPE", "QUARTZ", "RADEAU",
  "SÉMAPHORE", "TAMBOUR", "URANIUM", "VEILLEUR", "WAGON", "XÉNON", "YOLE", "ZINC",
  "ANCRE", "BALISE", "CÂBLE", "DÉRIVE", "ÉPAVE", "FUSÉE", "GALET", "HÉLICE",
] as const;

/** Letters of the challenges: no O or I (read as digits on a teleprinter strip). */
const CHALLENGE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export interface RadioRules {
  /** The 8 letters used by the book, in its row/column order. */
  letters: string[];
  /** grid[row][col]: answer to the challenge (letters[row], letters[col]). */
  grid: string[][];
}

export interface Call {
  row: number;
  col: number;
  /** Challenge as printed on the strip, e.g. "K-T". */
  challenge: string;
  /** Words on the six keys for this call, the answer among them. */
  keys: string[];
  /** Quiet time before this call, in ms. */
  waitMs: number;
}

export interface RadioState {
  /** Module clock, ms since the bomb started. */
  clock: number;
  /** Index of the current (or next) call. */
  call: number;
  calling: boolean;
  /** Clock at which the next call starts (asleep) or the current one times out (calling). */
  at: number;
  calls: Call[];
}

export type RadioAction = { type: "key"; key: number };

export const answerOf = (call: Call, rules: RadioRules) => rules.grid[call.row]![call.col]!;
/** Whole seconds left to answer the current call (0 when quiet). */
export const secondsLeft = (s: RadioState) => (s.calling ? Math.max(0, Math.ceil((s.at - s.clock) / 1000)) : 0);

function drawCall(rng: Rng, rules: RadioRules, waitMs: number): Call {
  const row = rng.int(0, 7);
  const col = rng.int(0, 7);
  const answer = rules.grid[row]![col]!;
  // Decoys from the same row and column of the book: one letter misheard gives one of them.
  const near = [...rules.grid[row]!, ...rules.grid.map((r) => r[col]!)].filter((w) => w !== answer);
  const decoys = rng.sample([...new Set(near)], KEYS - 1);
  return { row, col, challenge: `${rules.letters[row]}-${rules.letters[col]}`, keys: rng.shuffle([answer, ...decoys]), waitMs };
}

export const radioLogic: ModuleLogic<RadioRules, RadioState, RadioAction> = {
  id: "radio",
  name: "Poste radio",
  stars: 1,
  kind: "needy",

  rules(rng) {
    const letters = rng.sample([...CHALLENGE_LETTERS], 8);
    const words = rng.shuffle([...WORDS]);
    return { letters, grid: Array.from({ length: 8 }, (_, r) => words.slice(r * 8, r * 8 + 8)) };
  },

  generate(rng, _info, rules) {
    const calls = Array.from({ length: CALLS }, (_, i) =>
      drawCall(rng, rules, i === 0 ? rng.int(FIRST_CALL_MS[0], FIRST_CALL_MS[1]) : rng.int(INTERVAL_MS[0], INTERVAL_MS[1])),
    );
    return { clock: 0, call: 0, calling: false, at: calls[0]!.waitMs, calls };
  },

  tick(state, dtMs) {
    const clock = state.clock + dtMs;
    if (!state.calling) {
      if (clock < state.at) return { state: { ...state, clock }, result: "ok" };
      return { state: { ...state, clock, calling: true, at: state.at + ANSWER_MS }, result: "ok" };
    }
    if (clock < state.at) return { state: { ...state, clock }, result: "ok" };
    // No answer in time: strike, and the radio goes quiet until the next call.
    return { state: sleep({ ...state, clock }), result: "strike" };
  },

  apply(state, action, ctx) {
    if (!state.calling) return { state, result: "ok" };
    const call = state.calls[state.call]!;
    if (call.keys[action.key] !== answerOf(call, ctx.rules)) return { state, result: "strike" };
    return { state: sleep(state), result: "ok" };
  },

  solution(state, ctx) {
    if (!state.calling) return [];
    const call = state.calls[state.call]!;
    return [{ type: "key", key: call.keys.indexOf(answerOf(call, ctx.rules)) }];
  },
};

function sleep(state: RadioState): RadioState {
  const next = Math.min(state.call + 1, state.calls.length - 1);
  return { ...state, calling: false, call: next, at: state.clock + state.calls[next]!.waitMs };
}
