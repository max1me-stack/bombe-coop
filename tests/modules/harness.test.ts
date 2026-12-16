import { describe, expect, it } from "vitest";
import {
  charge,
  COLOURS,
  designated,
  harnessLogic,
  wireToCut,
  type HarnessRules,
  type HarnessState,
  type Wire,
} from "../../src/modules/harness/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<HarnessRules, HarnessState>(harnessLogic);
const rules: HarnessRules = { value: { black: 0, white: 1, yellow: 2, blue: 3, grey: 4 } };
const base = all[0]!.ctx.info;
const info = (matricule: string, broken = false) => ({ ...base, matricule, seals: [{ number: 4, broken }] });
const w = (from: number, to: number, main: Wire["main"], stripe: Wire["stripe"] = null): Wire => ({ from, to, main, stripe });

describe("Faisceau d'amorçage", () => {
  it("4 to 6 distinct wires, palette colours only, the wire to cut crosses (1000 seeds)", () => {
    for (const c of all) {
      const { wires } = c.state;
      expect(wires.length).toBeGreaterThanOrEqual(4);
      expect(wires.length).toBeLessThanOrEqual(6);
      for (const x of wires) {
        expect(COLOURS).toContain(x.main);
        if (x.stripe) {
          expect(COLOURS).toContain(x.stripe);
          expect(x.stripe).not.toBe(x.main);
        }
      }
      expect(new Set(wires.map((x) => x.from)).size).toBe(wires.length);
      expect(new Set(wires.map((x) => x.to)).size).toBe(wires.length);
      const t = wireToCut(c.state, c.ctx)!;
      expect(wires[t]!.to).not.toBe(wires[t]!.from);
    }
  });

  it("the solution solves without any strike (1000 seeds)", () => {
    for (const c of all) expect(expectSolvable(harnessLogic, c)).toEqual(["solved"]);
  });

  it("charge = main × 2 + stripe", () => {
    expect(charge(w(0, 1, "grey", "blue"), rules)).toBe(11);
    expect(charge(w(0, 1, "white"), rules)).toBe(2);
  });

  it("highest charge, ties to the smallest left terminal; lowest with a broken seal", () => {
    const wires = [w(0, 3, "blue"), w(2, 4, "yellow", "white"), w(3, 5, "grey"), w(5, 2, "blue", "yellow"), w(4, 0, "black", "white")];
    // charges: 6, 5, 8, 8, 1 → tie 8 between terminals 4 (index 2) and 6 (index 3)
    const s = { wires: [...wires].sort((a, b) => a.from - b.from), cut: wires.map(() => false) };
    const order = s.wires.map((x) => x.from);
    expect(order).toEqual([0, 2, 3, 4, 5]);
    expect(designated(s, info("ZZZZZ1"), rules)).toBe(2); // grey on terminal 4
    expect(designated(s, info("ZZZZZ1", true), rules)).toBe(3); // black/white, charge 1
  });

  it("redirection to the next occupied terminal below, the last one wrapping to the first", () => {
    const wires = [w(0, 3, "white"), w(2, 1, "black"), w(5, 2, "grey")];
    const s = { wires, cut: [false, false, false] };
    // grey on terminal 6 → ends on C
    expect(wireToCut(s, { info: info("ZZZZZ1"), rules })).toBe(2);
    expect(wireToCut(s, { info: info("ZZCZZ1"), rules })).toBe(0); // 6 → 1
    // the next one below skips a cut wire
    expect(wireToCut({ wires, cut: [true, false, false] }, { info: info("ZZCZZ1"), rules })).toBe(1);
  });

  it("a wrong cut strikes, stays cut, and the rule applies to the wires left", () => {
    for (const c of all.slice(0, 300)) {
      const t = wireToCut(c.state, c.ctx)!;
      const wrong = c.state.wires.findIndex((_, i) => i !== t);
      const r = run(harnessLogic, c.state, [{ type: "cut", wire: wrong }], c.ctx);
      expect(r.results).toEqual(["strike"]);
      expect(r.state.cut[wrong]).toBe(true);
      const again = run(harnessLogic, r.state, [{ type: "cut", wire: wrong }], c.ctx);
      expect(again.results).toEqual(["ok"]);
      const rest = run(harnessLogic, r.state, harnessLogic.solution(r.state, c.ctx), c.ctx);
      expect(rest.results).toEqual(["solved"]);
    }
  });
});
