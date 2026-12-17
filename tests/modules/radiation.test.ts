import { describe, expect, it } from "vitest";
import { BARS, expectedPattern, level, NOTCHES, radiationLogic, RISE_MS, samePattern, type RadiationRules, type RadiationState } from "../../src/modules/radiation/logic";
import { cases } from "./common";

const all = cases<RadiationRules, RadiationState>(radiationLogic, 300);
type Ctx = (typeof all)[0]["ctx"];
const tick = (s: RadiationState, ms: number, ctx: Ctx) => radiationLogic.tick!(s, ms, ctx);
function untilRise(s: RadiationState, ctx: Ctx): RadiationState {
  let st = s;
  while (!st.rising) st = tick(st, 500, ctx).state;
  return st;
}

describe("radiation", () => {
  it("table: 12 distinct codes and patterns, every pattern has its last-notch twin", () => {
    for (const { ctx } of all.slice(0, 50)) {
      const t = ctx.rules.table;
      expect(new Set(t.map((x) => x.code)).size).toBe(12);
      expect(new Set(t.map((x) => x.pattern.join())).size).toBe(12);
      for (const x of t) {
        const twin = [...x.pattern];
        twin[NOTCHES - 1] = !twin[NOTCHES - 1];
        expect(t.some((y) => samePattern(y.pattern, twin))).toBe(true);
      }
    }
  });

  it("rack: four distinct bars, exactly one fits each code", () => {
    for (const { ctx, state } of all) {
      expect(state.bars).toHaveLength(BARS);
      expect(new Set(state.bars.map((b) => b.join())).size).toBe(BARS);
      for (const e of state.events) {
        const want = expectedPattern(e.code, ctx.rules, ctx.info.cells);
        expect(state.bars.filter((b) => samePattern(b, want))).toHaveLength(1);
      }
    }
  });

  it("wear rule: with no cell the last notch is inverted", () => {
    const { ctx } = all[0]!;
    const code = ctx.rules.table[0]!.code;
    const a = expectedPattern(code, ctx.rules, 0);
    const b = expectedPattern(code, ctx.rules, 2);
    expect(a.slice(0, -1)).toEqual(b.slice(0, -1));
    expect(a.at(-1)).toBe(!b.at(-1));
  });

  it("right bar brings the needle down; wrong bar strikes and the needle keeps rising", () => {
    for (const { ctx, state } of all) {
      const s = tick(untilRise(state, ctx), 10_000, ctx).state;
      expect(level(s)).toBeGreaterThan(20);
      const sol = radiationLogic.solution(s, ctx);
      const right = (sol[0] as { bar: number }).bar;
      const wrong = (right + 1) % BARS;
      const w = radiationLogic.apply(radiationLogic.apply(s, { type: "take", bar: wrong }, ctx).state, { type: "insert" }, ctx);
      expect(w.result).toBe("strike");
      expect(w.state.rising).toBe(true);
      expect(w.state.held).toBeNull();
      let r = s;
      const results: string[] = [];
      for (const a of sol) {
        const x = radiationLogic.apply(r, a, ctx);
        r = x.state;
        results.push(x.result);
      }
      expect(results).not.toContain("strike");
      expect(r.rising).toBe(false);
      expect(level(r)).toBe(0);
    }
  });

  it("needle at 100 strikes once, after 45 s", () => {
    for (const { ctx, state } of all.slice(0, 100)) {
      const s = untilRise(state, ctx);
      const almost = tick(s, RISE_MS - 600, ctx);
      expect(almost.result).toBe("ok");
      const out = tick(almost.state, 1000, ctx);
      expect(out.result).toBe("strike");
      expect(out.state.rising).toBe(false);
    }
  });

  it("inserting while quiet does nothing", () => {
    for (const { ctx, state } of all.slice(0, 20)) {
      const r = radiationLogic.apply(radiationLogic.apply(state, { type: "take", bar: 0 }, ctx).state, { type: "insert" }, ctx);
      expect(r.result).toBe("ok");
      expect(r.state.held).toBeNull();
    }
  });
});

describe("radiation rack lock", () => {
  it("rods cannot be taken while the counter sleeps", () => {
    for (const { ctx, state } of all.slice(0, 20)) {
      expect(radiationLogic.apply(state, { type: "take", bar: 1 }, ctx).state.held).toBeNull();
    }
  });
});
