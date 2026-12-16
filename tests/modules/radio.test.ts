import { describe, expect, it } from "vitest";
import { ANSWER_MS, answerOf, KEYS, radioLogic, WORDS, type RadioRules, type RadioState } from "../../src/modules/radio/logic";
import { cases } from "./common";

const all = cases<RadioRules, RadioState>(radioLogic, 300);
const tick = (s: RadioState, ms: number, ctx: (typeof all)[0]["ctx"]) => radioLogic.tick!(s, ms, ctx);
/** Runs the clock until the radio calls. */
function untilCall(s: RadioState, ctx: (typeof all)[0]["ctx"]): RadioState {
  let st = s;
  while (!st.calling) st = tick(st, 500, ctx).state;
  return st;
}

describe("radio", () => {
  it("book: 64 distinct words, 8 distinct letters, no O or I", () => {
    for (const { ctx } of all.slice(0, 50)) {
      expect(new Set(ctx.rules.grid.flat()).size).toBe(64);
      expect(ctx.rules.grid.flat().every((w) => (WORDS as readonly string[]).includes(w))).toBe(true);
      expect(new Set(ctx.rules.letters).size).toBe(8);
      expect(ctx.rules.letters.some((l) => l === "O" || l === "I")).toBe(false);
    }
  });

  it("each call shows six distinct words, the answer exactly once", () => {
    for (const { ctx, state } of all) {
      for (const c of state.calls) {
        expect(c.keys).toHaveLength(KEYS);
        expect(new Set(c.keys).size).toBe(KEYS);
        expect(c.keys.filter((k) => k === answerOf(c, ctx.rules))).toHaveLength(1);
      }
    }
  });

  it("silent until the first call, keys do nothing meanwhile", () => {
    for (const { ctx, state } of all.slice(0, 50)) {
      expect(state.calling).toBe(false);
      expect(state.at).toBeGreaterThanOrEqual(35_000);
      expect(radioLogic.apply(state, { type: "key", key: 0 }, ctx)).toEqual({ state, result: "ok" });
      expect(radioLogic.solution(state, ctx)).toEqual([]);
    }
  });

  it("right key quiets the radio for 60-90 s; wrong key strikes and the call goes on", () => {
    for (const { ctx, state } of all) {
      const s = untilCall(state, ctx);
      const call = s.calls[s.call]!;
      const wrong = call.keys.findIndex((k) => k !== answerOf(call, ctx.rules));
      const w = radioLogic.apply(s, { type: "key", key: wrong }, ctx);
      expect(w.result).toBe("strike");
      expect(w.state.calling).toBe(true);
      const [right] = radioLogic.solution(s, ctx);
      const r = radioLogic.apply(s, right!, ctx);
      expect(r.result).toBe("ok");
      expect(r.state.calling).toBe(false);
      expect(r.state.at - r.state.clock).toBeGreaterThanOrEqual(60_000);
      expect(r.state.at - r.state.clock).toBeLessThanOrEqual(90_000);
    }
  });

  it("no answer within 40 s strikes once, then the radio goes quiet", () => {
    for (const { ctx, state } of all.slice(0, 100)) {
      const s = untilCall(state, ctx);
      const almost = tick(s, ANSWER_MS - 600, ctx);
      expect(almost.result).toBe("ok");
      expect(almost.state.calling).toBe(true);
      const out = tick(almost.state, 1000, ctx);
      expect(out.result).toBe("strike");
      expect(out.state.calling).toBe(false);
      expect(tick(out.state, 1000, ctx).result).toBe("ok");
    }
  });
});
