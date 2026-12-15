import { describe, expect, it } from "vitest";
import { FIGURES, figurePoint, expectedSetting, scopeLogic, type ScopeRules, type ScopeState } from "../../src/modules/scope/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<ScopeRules, ScopeState>(scopeLogic);

/** Rough signature of a drawn figure: where the trace touches the edges, and whether it has free ends. */
function signature(i: number): string {
  const f = FIGURES[i]!;
  const pts = Array.from({ length: 2000 }, (_, k) => figurePoint(f, k / 2000));
  let top = 0;
  let right = 0;
  for (let k = 1; k < pts.length; k++) {
    if (pts[k]![1] > 0.999 && pts[k - 1]![1] <= 0.999) top++;
    if (pts[k]![0] > 0.999 && pts[k - 1]![0] <= 0.999) right++;
  }
  return `${top}/${right}/${f.open}/${f.p}x${f.q}`;
}

describe("Oscilloscope", () => {
  it("12 distinct figures", () => {
    expect(new Set(FIGURES.map((_, i) => signature(i))).size).toBe(12);
  });

  it("rules: codes are a permutation of 1-12, calibrations distinct with X ≠ Y", () => {
    for (const c of all.slice(0, 100)) {
      expect([...c.ctx.rules.codes].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
      const keys = c.ctx.rules.calibration.map((p) => `${p.x}${p.y}`);
      expect(new Set(keys).size).toBe(12);
      for (const p of c.ctx.rules.calibration) expect(p.x).not.toBe(p.y);
    }
  });

  it("the solution solves without strike on 1000 seeds, never starting on the answer", () => {
    for (const c of all) {
      const t = expectedSetting(c.state, c.ctx);
      expect(c.state.x === t.x && c.state.y === t.y).toBe(false);
      const results = expectSolvable(scopeLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("a vowel in the matricule swaps X and Y", () => {
    const c = all[0]!;
    const rules: ScopeRules = { ...c.ctx.rules, codes: c.ctx.rules.codes.map((_, i) => i + 1), calibration: c.ctx.rules.calibration.map(() => ({ x: 2, y: 5 })) };
    expect(expectedSetting({ figure: 3 }, { info: { ...c.ctx.info, matricule: "BCDFG7" }, rules })).toEqual({ x: 2, y: 5 });
    expect(expectedSetting({ figure: 3 }, { info: { ...c.ctx.info, matricule: "BCAFG7" }, rules })).toEqual({ x: 5, y: 2 });
  });

  it("SYNCHRO on a wrong setting strikes and keeps the switches; switches wrap 6 → 1", () => {
    const c = all[2]!;
    const r = run(scopeLogic, c.state, [{ type: "sync" }], c.ctx);
    expect(r.results).toEqual(["strike"]);
    expect(r.state).toEqual(c.state);
    const w = run(scopeLogic, { ...c.state, x: 6 }, [{ type: "knob", axis: "x", delta: 1 }], c.ctx);
    expect(w.state.x).toBe(1);
  });
});
