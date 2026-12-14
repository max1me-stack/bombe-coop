import { hasBrokenSeal, lastDigit, MAX_CELLS } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";
import type { BombInfo } from "../../core/types";

/**
 * Tableau de charge ★★ — six circuit breakers and an ammeter.
 * Reach the target load (table cells × broken seal) while respecting the constraint of the day.
 * Going over 25 A trips every breaker and costs a strike.
 */

export const BREAKER_COUNT = 6;
export const OVERLOAD_AMPS = 25;
export const METER_MAX = 30;
/** Highest rating printed on a breaker plate. */
export const MAX_RATING = 24;

export type ConstraintId = "neighbours" | "consecutive" | "strongestOff" | "count";

export const CONSTRAINT_TEXT: Record<ConstraintId, string> = {
  neighbours: "Deux disjoncteurs voisins ne doivent jamais être enclenchés ensemble.",
  consecutive: "Deux charges consécutives (ex. 7 A et 8 A) ne doivent jamais être enclenchées ensemble.",
  strongestOff: "Le disjoncteur de plus forte charge doit rester déclenché (O).",
  count: "Le nombre de disjoncteurs enclenchés doit être égal au dernier chiffre du matricule modulo 4, plus 1.",
};

export interface BreakersRules {
  /** target[cells][broken ? 1 : 0] in amperes. */
  target: number[][];
  constraint: ConstraintId;
}

export interface BreakersState {
  /** Amperes printed on each plate, left to right. */
  values: number[];
  /** true = I (on, lever up). */
  on: boolean[];
  solved: boolean;
}

export type BreakersAction = { type: "toggle"; index: number } | { type: "arm" };

export const load = (values: number[], on: boolean[]) => values.reduce((sum, v, i) => sum + (on[i] ? v : 0), 0);

export function targetAmps(info: BombInfo, rules: BreakersRules): number {
  return rules.target[info.cells]?.[hasBrokenSeal(info) ? 1 : 0] ?? 0;
}

export function respectsConstraint(values: number[], on: boolean[], info: BombInfo, constraint: ConstraintId): boolean {
  const idx = on.flatMap((x, i) => (x ? [i] : []));
  switch (constraint) {
    case "neighbours":
      return idx.every((i) => !on[i + 1]);
    case "consecutive":
      return idx.every((i) => idx.every((j) => Math.abs((values[i] ?? 0) - (values[j] ?? 0)) !== 1));
    case "strongestOff": {
      const max = Math.max(...values);
      return values.every((v, i) => v !== max || !on[i]);
    }
    case "count":
      return idx.length === (lastDigit(info) % 4) + 1;
  }
}

export function isSolution(values: number[], on: boolean[], ctx: ModuleCtx<BreakersRules>): boolean {
  return load(values, on) === targetAmps(ctx.info, ctx.rules) && respectsConstraint(values, on, ctx.info, ctx.rules.constraint);
}

/** Every on/off combination that solves the module. */
export function allSolutions(values: number[], ctx: ModuleCtx<BreakersRules>): boolean[][] {
  const out: boolean[][] = [];
  for (let mask = 0; mask < 1 << values.length; mask++) {
    const on = values.map((_, i) => (mask & (1 << i)) !== 0);
    if (isSolution(values, on, ctx)) out.push(on);
  }
  return out;
}

export const breakersLogic: ModuleLogic<BreakersRules, BreakersState, BreakersAction> = {
  id: "breakers",
  name: "Tableau de charge",
  stars: 2,
  kind: "regular",

  rules(rng) {
    // 10..24: always reachable with 1 to 4 breakers rated 1..MAX_RATING.
    const target = Array.from({ length: MAX_CELLS + 1 }, () => [rng.int(10, 24), rng.int(10, 24)]);
    const constraint = rng.pick<ConstraintId>(["neighbours", "consecutive", "strongestOff", "count"]);
    return { target, constraint };
  },

  generate(rng, info, rules) {
    const ctx = { info, rules };
    const target = targetAmps(info, rules);
    const ratings = Array.from({ length: MAX_RATING }, (_, i) => i + 1);
    for (let attempt = 0; attempt < 20000; attempt++) {
      // Build a solution first (k breakers summing to the target), then add decoys.
      const k = rules.constraint === "count" ? (lastDigit(info) % 4) + 1 : rng.int(2, 4);
      const head = rng.sample(ratings, k - 1);
      const last = target - head.reduce((a, b) => a + b, 0);
      if (last < 1 || last > MAX_RATING || head.includes(last)) continue;
      const decoys = rng.sample(
        ratings.filter((r) => r !== last && !head.includes(r)),
        BREAKER_COUNT - k,
      );
      const values = rng.shuffle([...head, last, ...decoys]);
      const solutions = allSolutions(values, ctx);
      if (solutions.length !== 1) continue;
      // Starting position: safe (≤ 25 A) and not already the solution.
      for (let k = 0; k < 50; k++) {
        const on = values.map(() => rng.chance(0.35));
        if (load(values, on) <= OVERLOAD_AMPS && !isSolution(values, on, ctx)) return { values, on, solved: false };
      }
    }
    throw new Error("breakers: could not generate a board with a unique solution");
  },

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    if (action.type === "toggle") {
      const on = state.on.map((x, i) => (i === action.index ? !x : x));
      if (load(state.values, on) > OVERLOAD_AMPS) {
        // General trip: everything falls to O.
        return { state: { ...state, on: on.map(() => false) }, result: "strike" };
      }
      return { state: { ...state, on }, result: "ok" };
    }
    if (isSolution(state.values, state.on, ctx)) return { state: { ...state, solved: true }, result: "solved" };
    return { state, result: "strike" };
  },

  solution(state, ctx) {
    const target = allSolutions(state.values, ctx)[0];
    if (!target) return [];
    // Switch off first, then on, so the load never goes over the target.
    const offs = state.on.flatMap((x, i) => (x && !target[i] ? [{ type: "toggle" as const, index: i }] : []));
    const ons = state.on.flatMap((x, i) => (!x && target[i] ? [{ type: "toggle" as const, index: i }] : []));
    return [...offs, ...ons, { type: "arm" }];
  },
};
