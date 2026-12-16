import { hasBrokenSeal } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";
import type { BombInfo } from "../../core/types";

/**
 * Faisceau d'amorçage ★★ — cloth-covered wires between terminals 1-6 (left) and A-F (right).
 * Cut the wire of highest charge (lowest with a broken seal), unless it ends on a letter of the
 * matricule: then cut the wire leaving the next occupied terminal below.
 */

export const TERMINALS = 6;
export const LETTERS = "ABCDEF";

/** Palette validated by Max on 14/12/2026. */
export type WireColour = "black" | "white" | "yellow" | "blue" | "grey";
export const COLOURS: readonly WireColour[] = ["black", "white", "yellow", "blue", "grey"];
export const COLOUR_NAME: Record<WireColour, string> = { black: "noir", white: "blanc", yellow: "jaune", blue: "bleu", grey: "gris" };

export interface Wire {
  /** Left terminal, 0..5 (printed 1..6). */
  from: number;
  /** Right terminal, 0..5 (printed A..F). */
  to: number;
  main: WireColour;
  /** Tracer stripe of a second colour, or null. */
  stripe: WireColour | null;
}

export interface HarnessRules {
  /** Value 0..4 of each colour (a permutation). */
  value: Record<WireColour, number>;
}

export interface HarnessState {
  /** Sorted by left terminal. */
  wires: Wire[];
  cut: boolean[];
  solved: boolean;
}

export type HarnessAction = { type: "cut"; wire: number };

export const charge = (w: Wire, rules: HarnessRules) => rules.value[w.main] * 2 + (w.stripe ? rules.value[w.stripe] : 0);

/** Wire designated by rules 3-4 among the wires still intact (before the redirection). */
export function designated(state: Pick<HarnessState, "wires" | "cut">, info: BombInfo, rules: HarnessRules): number | undefined {
  const low = hasBrokenSeal(info);
  let best: number | undefined;
  state.wires.forEach((w, i) => {
    if (state.cut[i]) return;
    if (best === undefined) return void (best = i);
    const c = charge(w, rules);
    const b = charge(state.wires[best]!, rules);
    // Wires are sorted by left terminal: on a tie the first one found stays.
    if (low ? c < b : c > b) best = i;
  });
  return best;
}

/** Wire to cut: the designated one, or the next intact wire below it when it ends on a matricule letter. */
export function wireToCut(state: Pick<HarnessState, "wires" | "cut">, ctx: ModuleCtx<HarnessRules>): number | undefined {
  const d = designated(state, ctx.info, ctx.rules);
  if (d === undefined) return undefined;
  if (!ctx.info.matricule.includes(LETTERS[state.wires[d]!.to]!)) return d;
  const n = state.wires.length;
  for (let k = 1; k < n; k++) {
    const i = (d + k) % n;
    if (!state.cut[i]) return i;
  }
  return d;
}

export const harnessLogic: ModuleLogic<HarnessRules, HarnessState, HarnessAction> = {
  id: "harness",
  name: "Faisceau d'amorçage",
  stars: 2,
  kind: "regular",

  rules(rng) {
    const values = rng.shuffle([0, 1, 2, 3, 4]);
    return { value: Object.fromEntries(COLOURS.map((c, i) => [c, values[i]!])) as Record<WireColour, number> };
  },

  generate(rng, info, rules) {
    for (let attempt = 0; attempt < 10000; attempt++) {
      const n = rng.int(4, 6);
      const froms = rng.sample([0, 1, 2, 3, 4, 5], n).sort((a, b) => a - b);
      const tos = rng.sample([0, 1, 2, 3, 4, 5], n);
      const wires: Wire[] = froms.map((from, i) => {
        const main = rng.pick(COLOURS);
        const stripe = rng.chance(0.5) ? rng.pick(COLOURS.filter((c) => c !== main)) : null;
        return { from, to: tos[i]!, main, stripe };
      });
      // Every wire looks different, so the Expert can name it without ambiguity.
      const keys = wires.map((w) => `${w.main}/${w.stripe}`);
      if (new Set(keys).size !== n) continue;
      const cut = wires.map(() => false);
      const target = wireToCut({ wires, cut }, { info, rules });
      if (target === undefined) continue;
      // The wire to cut always crosses: it never ends on the terminal facing its start.
      if (wires[target]!.to === wires[target]!.from) continue;
      return { wires, cut, solved: false };
    }
    throw new Error("harness: could not generate a harness");
  },

  apply(state, action, ctx) {
    if (state.solved || state.cut[action.wire] || !state.wires[action.wire]) return { state, result: "ok" };
    const target = wireToCut(state, ctx);
    const cut = state.cut.map((x, i) => x || i === action.wire);
    if (action.wire === target) return { state: { ...state, cut, solved: true }, result: "solved" };
    // Wrong wire: it stays cut, and the rule now applies to the wires left.
    return { state: { ...state, cut }, result: "strike" };
  },

  solution(state, ctx) {
    const t = wireToCut(state, ctx);
    return t === undefined ? [] : [{ type: "cut", wire: t }];
  },
};
