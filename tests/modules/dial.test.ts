import { describe, expect, it } from "vitest";
import { CODE_NAMES, dialLogic, expectedNumber, type DialRules, type DialState } from "../../src/modules/dial/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<DialRules, DialState>(dialLogic);

describe("Cadran de liaison", () => {
  it("directory: 16 distinct 2-digit numbers", () => {
    for (const c of all.slice(0, 100)) {
      const nums = CODE_NAMES.map((n) => c.ctx.rules.directory[n]);
      expect(new Set(nums).size).toBe(16);
      for (const x of nums) expect(x).toBeGreaterThanOrEqual(10), expect(x).toBeLessThanOrEqual(99);
    }
  });

  it("the solution solves without strike on 1000 seeds", () => {
    for (const c of all) {
      const results = expectSolvable(dialLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("number: directory + call digit + last matricule digit, reversed if a seal is broken", () => {
    const base = all[0]!;
    const state = { ...base.state, codeName: "MARNE" as const, callDigit: 4 };
    const rules = { directory: { ...base.ctx.rules.directory, MARNE: 37 } };
    const info = { ...base.ctx.info, matricule: "ABCDE9", seals: [{ number: 2, broken: false }] };
    expect(expectedNumber(state, { info, rules })).toEqual([3, 7, 4, 9]);
    const broken = { ...info, seals: [{ number: 2, broken: true }] };
    expect(expectedNumber(state, { info: broken, rules })).toEqual([9, 4, 7, 3]);
  });

  it("wrong number strikes and resets; dialling on the cradle does nothing", () => {
    const c = all[1]!;
    const good = expectedNumber(c.state, c.ctx);
    const wrong = good.map((d, i) => (i === 0 ? (d + 1) % 10 : d));
    const r = run(dialLogic, c.state, [{ type: "dial", digit: 5 }, { type: "hook" }, ...wrong.map((digit) => ({ type: "dial", digit })), { type: "hook" }], c.ctx);
    expect(r.results.at(-1)).toBe("strike");
    expect(r.state.dialed).toEqual([]);
    expect(r.state.offHook).toBe(false);
  });

  it("too few digits is a strike, hanging up with nothing dialled is not", () => {
    const c = all[2]!;
    expect(run(dialLogic, c.state, [{ type: "hook" }, { type: "hook" }], c.ctx).results).toEqual(["ok", "ok"]);
    expect(run(dialLogic, c.state, [{ type: "hook" }, { type: "dial", digit: 1 }, { type: "hook" }], c.ctx).results.at(-1)).toBe("strike");
  });
});
