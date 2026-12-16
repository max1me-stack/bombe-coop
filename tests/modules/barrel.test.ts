import { describe, expect, it } from "vitest";
import { barrelLogic, extractionOrder, isActive, type BarrelRules, type BarrelState } from "../../src/modules/barrel/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<BarrelRules, BarrelState>(barrelLogic);

describe("Barillet de détonateurs", () => {
  it("2 to 4 active detonators, at least one inactive, distinct lots, 0 to 2 empty chambers (1000 seeds)", () => {
    for (const c of all) {
      const order = extractionOrder(c.state.chambers, c.ctx);
      expect(order.length).toBeGreaterThanOrEqual(2);
      expect(order.length).toBeLessThanOrEqual(4);
      const present = c.state.chambers.filter((d) => d !== null);
      expect(present.some((d) => !isActive(d!, c.ctx.info, c.ctx.rules))).toBe(true);
      expect(present.length).toBeGreaterThanOrEqual(4);
      expect(new Set(present.map((d) => d!.lot)).size).toBe(present.length);
    }
  });

  it("the solution solves without any strike (1000 seeds)", () => {
    for (const c of all) {
      const results = expectSolvable(barrelLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("ascending lots, descending with a broken seal", () => {
    const base = all[0]!;
    const chambers = [
      { head: "hex" as const, lot: 512 },
      { head: "hex" as const, lot: 230 },
      null,
      { head: "round" as const, lot: 704 },
      { head: "hex" as const, lot: 361 },
      { head: "notched" as const, lot: 889 },
    ];
    const rules = { activeHead: ["hex", "hex", "hex", "hex", "hex"] as BarrelRules["activeHead"] };
    const info = { ...base.ctx.info, matricule: "ABCDE9", seals: [{ number: 3, broken: false }] };
    // hex heads + lot ending in 9 (889).
    expect(extractionOrder(chambers, { info, rules })).toEqual([1, 4, 0, 5]);
    const broken = { ...info, seals: [{ number: 3, broken: true }] };
    expect(extractionOrder(chambers, { info: broken, rules })).toEqual([5, 0, 4, 1]);
  });

  it("an inactive or out-of-sequence extraction strikes, removes the detonator, and the sequence goes on", () => {
    for (const c of all.slice(0, 200)) {
      const order = extractionOrder(c.state.chambers, c.ctx);
      // Out of sequence: the second active one first.
      const wrong = order[1]!;
      const s = { ...c.state, loupe: wrong };
      const r = run(barrelLogic, s, [{ type: "extract" }], c.ctx);
      expect(r.results).toEqual(["strike"]);
      expect(r.state.extracted[wrong]).toBe(true);
      // The rest of the sequence still solves.
      const rest = run(barrelLogic, r.state, barrelLogic.solution(r.state, c.ctx), c.ctx);
      expect(rest.results.at(-1)).toBe("solved");
      expect(rest.results).not.toContain("strike");

      const inactive = c.state.chambers.findIndex((d) => d && !isActive(d, c.ctx.info, c.ctx.rules));
      const r2 = run(barrelLogic, { ...c.state, loupe: inactive }, [{ type: "extract" }], c.ctx);
      expect(r2.results).toEqual(["strike"]);
    }
  });

  it("empty chambers and turning are harmless", () => {
    const c = all.find((x) => x.state.chambers.includes(null))!;
    const empty = c.state.chambers.indexOf(null);
    const r = run(barrelLogic, { ...c.state, loupe: empty }, [{ type: "extract" }, { type: "turn", dir: 1 }, { type: "turn", dir: -1 }], c.ctx);
    expect(r.results).toEqual(["ok", "ok", "ok"]);
    expect(r.state.loupe).toBe(empty);
  });
});
