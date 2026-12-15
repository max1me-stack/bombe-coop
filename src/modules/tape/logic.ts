import type { ModuleCtx, ModuleLogic } from "../../core/module";

/**
 * Lecteur de bande perforée ★★ — 5-channel paper tape.
 * The Defuser cranks the tape row by row and describes each row of holes. The Expert decodes the
 * 5 rows with the D-5 code into a word (reading the tape mirrored and backwards when it was mounted
 * upside down), looks up the answer character for that word, and the Defuser punches its pattern.
 */

/** A row of tape: 5 holes, channel 1 first (true = hole). */
export type Row = readonly boolean[];
export const CHANNELS = 5;
/** The 32 characters of the D-5 code. */
export const SYMBOLS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** Words that can be on the tape. */
export const WORDS = [
  "CRUES", "DUNES", "FORTS", "GIVRE", "HALTE", "JETEE", "LANDE", "MOLES", "NEIGE", "ORAGE",
  "PISTE", "QUAIS", "RADAR", "SONDE", "TALUS", "VIGIE", "BORNE", "CIBLE", "DIGUE", "FANAL",
] as const;
export type Word = (typeof WORDS)[number];

export const patternOf = (n: number): Row => Array.from({ length: CHANNELS }, (_, i) => ((n >> (CHANNELS - 1 - i)) & 1) === 1);
export const rowKey = (r: Row) => r.map((h) => (h ? "1" : "0")).join("");
const mirror = (r: Row): Row => [...r].reverse();

export interface TapeRules {
  /** D-5 code: character → pattern number (0-31), a permutation. */
  code: Record<string, number>;
  /** Answer character for each word. */
  answers: Record<Word, string>;
}

export interface TapeState {
  word: Word;
  /** True when mounted upside down (arrow ▼). */
  reversed: boolean;
  /** The 5 rows as they pass in the window (what the Defuser sees), fixed at generation. */
  rows: Row[];
  /** Row under the reading window: 0-4, then 5 = "end of tape" triangle. */
  cursor: number;
  /** Channel keys pressed down. */
  keys: boolean[];
  /** Rows already punched out (wrong ones included, shown cut). */
  punched: Array<{ row: Row; ok: boolean }>;
  solved: boolean;
}

export type TapeAction = { type: "crank"; delta: 1 | -1 } | { type: "key"; channel: number } | { type: "punch" };

const charRow = (rules: TapeRules, ch: string): Row => patternOf(rules.code[ch]!);

/** The rows of tape as they pass in the window, in order. */
export function tapeRows(state: Pick<TapeState, "word" | "reversed">, rules: TapeRules): Row[] {
  const rows = [...state.word].map((ch) => charRow(rules, ch));
  return state.reversed ? rows.reverse().map(mirror) : rows;
}

/** Decodes rows read as-is (what the Expert gets if they forget to turn the tape around). */
export function decode(rows: Row[], rules: TapeRules): string {
  const byKey = new Map(Object.entries(rules.code).map(([ch, n]) => [rowKey(patternOf(n)), ch]));
  return rows.map((r) => byKey.get(rowKey(r)) ?? "?").join("");
}

export const expectedRow = (state: Pick<TapeState, "word">, rules: TapeRules): Row => charRow(rules, rules.answers[state.word]);

/** A word read the wrong way round must never give another word of the list. */
function misreadsCleanly(rules: TapeRules): boolean {
  const list = new Set<string>(WORDS);
  return WORDS.every((w) => {
    const flipped = decode(tapeRows({ word: w, reversed: true }, rules), rules);
    return flipped === w || !list.has(flipped);
  });
}

export const tapeLogic: ModuleLogic<TapeRules, TapeState, TapeAction> = {
  id: "tape",
  name: "Lecteur de bande perforée",
  stars: 2,
  kind: "regular",

  rules(rng) {
    for (;;) {
      const perm = rng.shuffle(Array.from({ length: 32 }, (_, i) => i));
      const code = Object.fromEntries([...SYMBOLS].map((ch, i) => [ch, perm[i]!]));
      // The answer can never be the blank row: punching nothing punches nothing.
      const punchable = [...SYMBOLS].filter((ch) => code[ch] !== 0);
      const answers = Object.fromEntries(WORDS.map((w) => [w, rng.pick(punchable)])) as Record<Word, string>;
      const rules = { code, answers };
      if (misreadsCleanly(rules)) return rules;
    }
  },

  generate(rng, _info, rules) {
    const word = rng.pick(WORDS);
    const reversed = rng.chance(0.5);
    return { word, reversed, rows: tapeRows({ word, reversed }, rules), cursor: 0, keys: Array(CHANNELS).fill(false), punched: [], solved: false };
  },

  apply(state, action, ctx: ModuleCtx<TapeRules>) {
    if (state.solved) return { state, result: "ok" };
    if (action.type === "crank") return { state: { ...state, cursor: (state.cursor + action.delta + 6) % 6 }, result: "ok" };
    if (action.type === "key") {
      if (action.channel < 0 || action.channel >= CHANNELS) return { state, result: "ok" };
      return { state: { ...state, keys: state.keys.map((k, i) => (i === action.channel ? !k : k)) }, result: "ok" };
    }
    // Punch: nothing pressed punches nothing.
    if (!state.keys.some(Boolean)) return { state, result: "ok" };
    const ok = rowKey(state.keys) === rowKey(expectedRow(state, ctx.rules));
    const punched = [...state.punched, { row: [...state.keys], ok }];
    const keys = Array(CHANNELS).fill(false);
    return ok ? { state: { ...state, keys, punched, solved: true }, result: "solved" } : { state: { ...state, keys, punched }, result: "strike" };
  },

  solution(state, ctx) {
    const target = expectedRow(state, ctx.rules);
    const toggles = state.keys.flatMap((k, i): TapeAction[] => (k !== target[i] ? [{ type: "key", channel: i }] : []));
    return [...toggles, { type: "punch" }];
  },
};
