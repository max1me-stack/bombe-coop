import { describe, expect, it } from "vitest";
import { isClosed, popcount, pressMask, pressSet, relaysLogic, RELAYS, type RelaysRules, type RelaysState } from "../../src/modules/relays/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<RelaysRules, RelaysState>(relaysLogic);

describe("Banc de relais", () => {
  it("each relay is wired to 1 to 3 others", () => {
    for (const c of all.slice(0, 200))
      c.ctx.rules.links.forEach((l, i) => {
        expect(l.length).toBeGreaterThanOrEqual(1);
        expect(l.length).toBeLessThanOrEqual(3);
        expect(l).not.toContain(i);
        expect(new Set(l).size).toBe(l.length);
      });
  });

  it("a safe sequence exists, 3 to 6 presses, and solves without any strike (1000 seeds)", () => {
    for (const c of all) {
      const actions = relaysLogic.solution(c.state, c.ctx);
      expect(actions.length).toBeGreaterThanOrEqual(3);
      expect(actions.length).toBeLessThanOrEqual(6);
      expect(popcount(pressSet(c.state.closed, c.ctx.rules))).toBe(actions.length);
      const results = expectSolvable(relaysLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("the set of relays to press is unique (exhaustive over the 512 sets)", () => {
    for (const c of all.slice(0, 100)) {
      let found = 0;
      for (let set = 0; set < 1 << RELAYS; set++) {
        let s = c.state.closed;
        for (let i = 0; i < RELAYS; i++) if (set & (1 << i)) s ^= pressMask(c.ctx.rules, i);
        if (s === (1 << RELAYS) - 1) found++;
      }
      expect(found).toBe(1);
    }
  });

  it("pressing a closed relay strikes and still flips", () => {
    for (const c of all.slice(0, 200)) {
      const i = Array.from({ length: RELAYS }, (_, k) => k).find((k) => isClosed(c.state.closed, k));
      if (i === undefined) continue;
      const r = run(relaysLogic, c.state, [{ type: "press", relay: i }], c.ctx);
      expect(r.results).toEqual(["strike"]);
      expect(r.state.closed).toBe(c.state.closed ^ pressMask(c.ctx.rules, i));
    }
  });

  it("wiring is directed: a press flips the relay and its targets only", () => {
    const rules: RelaysRules = { links: [[3], [0], [1], [6], [3], [4], [7], [8], [2]] };
    expect(pressMask(rules, 3)).toBe((1 << 3) | (1 << 6));
    expect(pressMask(rules, 6)).toBe((1 << 6) | (1 << 7));
  });
});
