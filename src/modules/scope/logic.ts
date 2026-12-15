import { hasVowel } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";

/**
 * Oscilloscope ★★ — a Lissajous figure on a round screen.
 * The Expert identifies the figure on a plate of 12 drawings (code L-1 to L-12), reads the
 * calibration (X, Y) for that code, swaps X and Y if the matricule has a vowel, and the Defuser
 * sets the two rotary switches then presses SYNCHRO.
 */

/** A figure: x = f(p·t), y = f(q·t). Closed ones loop forever; open ones retrace between two free ends. */
export interface Figure {
  p: number;
  q: number;
  open: boolean;
}

/** The 12 figures, in the order of the manual's plate. Pairs differ only by open/closed on purpose. */
export const FIGURES: readonly Figure[] = [
  { p: 1, q: 2, open: false },
  { p: 1, q: 2, open: true },
  { p: 2, q: 1, open: false },
  { p: 2, q: 1, open: true },
  { p: 1, q: 3, open: false },
  { p: 1, q: 3, open: true },
  { p: 3, q: 1, open: false },
  { p: 3, q: 1, open: true },
  { p: 2, q: 3, open: false },
  { p: 2, q: 3, open: true },
  { p: 3, q: 2, open: false },
  { p: 3, q: 2, open: true },
];
export const POSITIONS = 6;

/** Point of a figure at parameter u in [0, 1), coordinates in [-1, 1]. Shared by the screen and the manual. */
export function figurePoint(f: Figure, u: number): [number, number] {
  if (f.open) {
    // Chebyshev-like curve: retraces itself, both ends free.
    const t = Math.PI * (u < 0.5 ? u * 2 : 2 - u * 2);
    return [Math.cos(f.p * t), Math.cos(f.q * t)];
  }
  const t = Math.PI * 2 * u;
  return [Math.sin(f.p * t + Math.PI / 4), Math.sin(f.q * t)];
}

export interface ScopeRules {
  /** Code number (1-12) printed under each figure of the plate, by figure index. */
  codes: number[];
  /** Calibration by code number (index 0 = L-1): switch positions 1-6, X ≠ Y. */
  calibration: Array<{ x: number; y: number }>;
}

export interface ScopeState {
  figure: number;
  x: number;
  y: number;
  solved: boolean;
}

export type ScopeAction = { type: "knob"; axis: "x" | "y"; delta: 1 | -1 } | { type: "sync" };

export function expectedSetting(state: Pick<ScopeState, "figure">, ctx: ModuleCtx<ScopeRules>): { x: number; y: number } {
  const code = ctx.rules.codes[state.figure]!;
  const c = ctx.rules.calibration[code - 1]!;
  return hasVowel(ctx.info) ? { x: c.y, y: c.x } : c;
}

const wrap = (v: number) => ((((v - 1) % POSITIONS) + POSITIONS) % POSITIONS) + 1;

export const scopeLogic: ModuleLogic<ScopeRules, ScopeState, ScopeAction> = {
  id: "scope",
  name: "Oscilloscope",
  stars: 2,
  kind: "regular",

  rules(rng) {
    const codes = rng.shuffle(Array.from({ length: FIGURES.length }, (_, i) => i + 1));
    // Distinct pairs with X ≠ Y, so the vowel rule always changes the answer.
    const pairs: Array<{ x: number; y: number }> = [];
    for (let x = 1; x <= POSITIONS; x++) for (let y = 1; y <= POSITIONS; y++) if (x !== y) pairs.push({ x, y });
    return { codes, calibration: rng.sample(pairs, FIGURES.length) };
  },

  generate(rng, info, rules) {
    const figure = rng.int(0, FIGURES.length - 1);
    const target = expectedSetting({ figure }, { info, rules });
    // Never start on the answer.
    let x = rng.int(1, POSITIONS);
    let y = rng.int(1, POSITIONS);
    if (x === target.x && y === target.y) x = wrap(x + 1);
    return { figure, x, y, solved: false };
  },

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    if (action.type === "knob") {
      const key = action.axis;
      return { state: { ...state, [key]: wrap(state[key] + action.delta) }, result: "ok" };
    }
    const t = expectedSetting(state, ctx);
    if (state.x === t.x && state.y === t.y) return { state: { ...state, solved: true }, result: "solved" };
    return { state, result: "strike" };
  },

  solution(state, ctx) {
    const t = expectedSetting(state, ctx);
    const steps = (from: number, to: number) => (to - from + POSITIONS) % POSITIONS;
    return [
      ...Array.from({ length: steps(state.x, t.x) }, (): ScopeAction => ({ type: "knob", axis: "x", delta: 1 })),
      ...Array.from({ length: steps(state.y, t.y) }, (): ScopeAction => ({ type: "knob", axis: "y", delta: 1 })),
      { type: "sync" },
    ];
  },
};
