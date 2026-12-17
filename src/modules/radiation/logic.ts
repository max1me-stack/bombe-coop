import type { ModuleLogic } from "../../core/module";

/**
 * Compteur de radiation — needy. Now and then the needle starts climbing (0 → 100 in 45 s) and a
 * two-digit isotope code shows up. The Defuser describes the notches of the four absorber bars, the
 * Expert finds the code's pattern in the manual and names the bar; the bar goes into the slot.
 * Wear rule: with no power cell on the crate, the last notch of the pattern is inverted.
 * Rack numbers 1-4 mean nothing (deliberate trap). Wrong bar or needle at 100 = strike.
 */

/** Notch positions along a bar, top to bottom. */
export const NOTCHES = 5;
export const BARS = 4;
export const CODES = 12;
export const RISE_MS = 45_000;
export const FIRST_MS: [number, number] = [45_000, 60_000];
export const INTERVAL_MS: [number, number] = [55_000, 85_000];
const EVENTS = 40;

/** Pattern: one boolean per notch position, true = notched. */
export type Pattern = boolean[];

export interface RadiationRules {
  /** The manual table, codes in ascending order. */
  table: { code: number; pattern: Pattern }[];
}

export interface RadiationState {
  clock: number;
  /** Index of the current (or next) rise in `events`. */
  event: number;
  rising: boolean;
  /** Clock at which the next rise starts (quiet) or at which the current one started (rising). */
  at: number;
  /** Code of each rise, drawn in advance. */
  events: { code: number; waitMs: number }[];
  /** Bars on the rack, left to right (rack numbers 1-4). */
  bars: Pattern[];
  /** Bar in the hand, if any. */
  held: number | null;
}

export type RadiationAction = { type: "take"; bar: number } | { type: "insert" } | { type: "release" };

export const samePattern = (a: Pattern, b: Pattern) => a.every((v, i) => v === b[i]);

/** Pattern the bar must have for this code on this crate (wear rule applied). */
export function expectedPattern(code: number, rules: RadiationRules, cells: number): Pattern {
  const p = [...rules.table.find((t) => t.code === code)!.pattern];
  if (cells === 0) p[NOTCHES - 1] = !p[NOTCHES - 1];
  return p;
}

/** Needle level 0..100 while rising. */
export function level(state: RadiationState): number {
  return state.rising ? Math.min(100, ((state.clock - state.at) / RISE_MS) * 100) : 0;
}

export const currentCode = (state: RadiationState) => state.events[state.event]!.code;

function toBits(n: number): Pattern {
  return Array.from({ length: NOTCHES }, (_, i) => ((n >> (NOTCHES - 1 - i)) & 1) === 1);
}

export const radiationLogic: ModuleLogic<RadiationRules, RadiationState, RadiationAction> = {
  id: "radiation",
  name: "Compteur de radiation",
  stars: 2,
  kind: "needy",

  rules(rng) {
    // Six pairs of patterns that differ only in the last notch: forgetting the wear rule (or
    // misreading the last notch) always lands on the twin.
    const heads = rng.sample(
      Array.from({ length: 1 << (NOTCHES - 1) }, (_, i) => i).filter((h) => h !== 0),
      CODES / 2,
    );
    const patterns = heads.flatMap((h) => [toBits(h << 1), toBits((h << 1) | 1)]);
    const codes = rng.sample(Array.from({ length: 90 }, (_, i) => i + 10), CODES).sort((a, b) => a - b);
    const shuffled = rng.shuffle(patterns);
    return { table: codes.map((code, i) => ({ code, pattern: shuffled[i]! })) };
  },

  generate(rng, info, rules) {
    // Two twin pairs on the rack: each needed bar sits next to its trap.
    const cells = info.cells;
    const pairs = new Map<string, number[]>();
    for (const t of rules.table) {
      const key = t.pattern.slice(0, NOTCHES - 1).join();
      pairs.set(key, [...(pairs.get(key) ?? []), t.code]);
    }
    const chosen = rng.sample([...pairs.values()], 2).flat();
    const bars = rng.shuffle(chosen.map((code) => expectedPattern(code, rules, cells)));
    const events = Array.from({ length: EVENTS }, (_, i) => ({
      code: rng.pick(chosen),
      waitMs: i === 0 ? rng.int(FIRST_MS[0], FIRST_MS[1]) : rng.int(INTERVAL_MS[0], INTERVAL_MS[1]),
    }));
    return { clock: 0, event: 0, rising: false, at: events[0]!.waitMs, events, bars, held: null };
  },

  tick(state, dtMs) {
    const clock = state.clock + dtMs;
    if (!state.rising) {
      if (clock < state.at) return { state: { ...state, clock }, result: "ok" };
      return { state: { ...state, clock, rising: true, at: state.at }, result: "ok" };
    }
    const s = { ...state, clock };
    if (level(s) < 100) return { state: s, result: "ok" };
    return { state: quiet(s), result: "strike" };
  },

  apply(state, action, ctx) {
    // The rack is locked while the counter sleeps: rods can only be taken during an alert.
    if (action.type === "take") {
      if (!state.rising) return { state, result: "ok" };
      return { state: { ...state, held: state.held === action.bar ? null : action.bar }, result: "ok" };
    }
    if (action.type === "release" || state.held === null) return { state: { ...state, held: null }, result: "ok" };
    // Insert: the bar goes in and comes back to the rack whatever happens.
    const bar = state.bars[state.held]!;
    const back = { ...state, held: null };
    if (!state.rising) return { state: back, result: "ok" };
    if (!samePattern(bar, expectedPattern(currentCode(state), ctx.rules, ctx.info.cells))) return { state: back, result: "strike" };
    return { state: quiet(back), result: "ok" };
  },

  solution(state, ctx) {
    if (!state.rising) return [];
    const want = expectedPattern(currentCode(state), ctx.rules, ctx.info.cells);
    const bar = state.bars.findIndex((b) => samePattern(b, want));
    return state.held === bar ? [{ type: "insert" }] : [{ type: "take", bar }, { type: "insert" }];
  },
};

function quiet(state: RadiationState): RadiationState {
  const next = Math.min(state.event + 1, state.events.length - 1);
  return { ...state, rising: false, held: null, event: next, at: state.clock + state.events[next]!.waitMs };
}
