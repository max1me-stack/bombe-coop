import { describe, expect, it } from "vitest";
import { Rng } from "../../src/core/rng";
import { generateBombInfo } from "../../src/core/info";
import {
  allSolutions,
  breakersLogic,
  load,
  OVERLOAD_AMPS,
  respectsConstraint,
  type BreakersRules,
  type BreakersState,
  type ConstraintId,
} from "../../src/modules/breakers/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<BreakersRules, BreakersState>(breakersLogic);

describe("Tableau de charge", () => {
  it("exactly one solution, safe start, solution solves without strike (1000 seeds)", () => {
    for (const c of all) {
      expect(allSolutions(c.state.values, c.ctx)).toHaveLength(1);
      expect(load(c.state.values, c.state.on)).toBeLessThanOrEqual(OVERLOAD_AMPS);
      const results = expectSolvable(breakersLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("each of the 4 constraints gives a unique solution on 250 seeds", () => {
    for (const constraint of ["neighbours", "consecutive", "strongestOff", "count"] as ConstraintId[]) {
      for (let i = 0; i < 250; i++) {
        const root = new Rng(`breakers-${constraint}-${i}`);
        const info = generateBombInfo(root.derive("info"));
        const rules = { ...breakersLogic.rules(root.derive("rules")), constraint };
        const state = breakersLogic.generate(root.derive("state"), info, rules);
        expect(allSolutions(state.values, { info, rules })).toHaveLength(1);
      }
    }
  });

  it("overload trips everything and strikes", () => {
    const c = all[0]!;
    const big = { ...c.state, values: [10, 10, 10, 1, 1, 1], on: [true, true, false, false, false, false] };
    const r = run(breakersLogic, big, [{ type: "toggle", index: 2 }], c.ctx);
    expect(r.results).toEqual(["strike"]);
    expect(r.state.on.every((x) => !x)).toBe(true);
  });

  it("arming on a wrong combination strikes", () => {
    for (const c of all.slice(0, 100)) {
      const r = run(breakersLogic, c.state, [{ type: "arm" }], c.ctx);
      expect(r.results).toEqual(["strike"]); // generated start is never the solution
    }
  });

  it("constraints", () => {
    const info = { ...all[0]!.ctx.info, matricule: "ABCDE6" }; // 6 % 4 + 1 = 3
    expect(respectsConstraint([1, 2, 3, 4, 5, 6], [true, true, false, false, false, false], info, "neighbours")).toBe(false);
    expect(respectsConstraint([1, 2, 3, 4, 5, 6], [true, false, true, false, false, false], info, "neighbours")).toBe(true);
    expect(respectsConstraint([7, 8, 3, 4, 5, 6], [true, false, false, false, false, false], info, "consecutive")).toBe(true);
    expect(respectsConstraint([7, 2, 8, 4, 5, 6], [true, false, true, false, false, false], info, "consecutive")).toBe(false);
    expect(respectsConstraint([1, 12, 3, 4, 5, 6], [false, true, false, false, false, false], info, "strongestOff")).toBe(false);
    expect(respectsConstraint([1, 2, 3, 4, 5, 6], [true, true, true, false, false, false], info, "count")).toBe(true);
  });
});
