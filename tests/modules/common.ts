import { generateBombInfo } from "../../src/core/info";
import type { AnyModuleLogic, ModuleCtx, ModuleResult } from "../../src/core/module";
import { Rng } from "../../src/core/rng";

export interface Case<R, S> {
  seed: string;
  ctx: ModuleCtx<R>;
  state: S;
}

/** n deterministic cases: random bomb info, rules and instance state. */
export function cases<R, S>(logic: AnyModuleLogic, n = 1000): Case<R, S>[] {
  return Array.from({ length: n }, (_, i) => {
    const seed = `${logic.id}-test-${i}`;
    const root = new Rng(seed);
    const info = generateBombInfo(root.derive("info"));
    const rules = logic.rules(root.derive("rules")) as R;
    const state = logic.generate(root.derive("state"), info, rules) as S;
    return { seed, ctx: { info, rules }, state };
  });
}

/** Applies actions; returns final state and the list of results. */
export function run<S>(logic: AnyModuleLogic, state: S, actions: unknown[], ctx: ModuleCtx<unknown>): { state: S; results: ModuleResult[] } {
  let s = state;
  const results: ModuleResult[] = [];
  for (const a of actions) {
    const r = logic.apply(s, a, ctx);
    s = r.state as S;
    results.push(r.result);
  }
  return { state: s, results };
}

/** Standard property: the solution solves without any strike. */
export function expectSolvable(logic: AnyModuleLogic, c: Case<unknown, unknown>): ModuleResult[] {
  const { results } = run(logic, c.state, logic.solution(c.state, c.ctx), c.ctx);
  return results;
}
