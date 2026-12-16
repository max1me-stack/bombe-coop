import type { Rng } from "./rng";
import type { BombInfo } from "./types";

export type Stars = 1 | 2 | 3;
export type ModuleResult = "ok" | "strike" | "solved";

export interface ModuleCtx<Rules> {
  info: BombInfo;
  rules: Rules;
}

/**
 * Pure logic of a module (no React, no Three.js, no DOM).
 * The SAME `rules` object drives the manual and the checks on the bomb.
 */
export interface ModuleLogic<Rules, State, Action> {
  id: string;
  /** Name as printed in the manual and on the module. */
  name: string;
  stars: Stars;
  kind: "regular" | "needy";
  /** Manual tables, from the rules seed (constant in fixed-manual mode). */
  rules(rng: Rng): Rules;
  /** Visible state of one instance, from the bomb seed. May use rules to guarantee a unique solution. */
  generate(rng: Rng, info: BombInfo, rules: Rules): State;
  apply(state: State, action: Action, ctx: ModuleCtx<Rules>): { state: State; result: ModuleResult };
  /**
   * A sequence of actions that solves the module from `state` (tests + dev button). For a needy
   * module: the actions that quiet it right now (empty when it is asleep).
   */
  solution(state: State, ctx: ModuleCtx<Rules>): Action[];
  /**
   * Needy modules only: advances the module's own clock by `dtMs` of real time. Wakes up, runs its
   * countdown and returns "strike" when the countdown runs out. Never "solved".
   */
  tick?(state: State, dtMs: number, ctx: ModuleCtx<Rules>): { state: State; result: ModuleResult };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyModuleLogic = ModuleLogic<any, any, any>;

/** Rules RNG for a module: same for every instance of that module in a game. */
export const rulesRng = (root: Rng, moduleId: string) => root.derive(`rules:${moduleId}`);
/** Bomb RNG for one instance. */
export const instanceRng = (root: Rng, moduleId: string, index: number) => root.derive(`module:${moduleId}:${index}`);
