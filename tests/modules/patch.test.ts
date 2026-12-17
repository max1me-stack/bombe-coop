import { describe, expect, it } from "vitest";
import { hasBrokenSeal } from "../../src/core/info";
import { CORD_COUNT, expectedLinks, patchLogic, STATIONS, type PatchRules, type PatchState } from "../../src/modules/patch/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<PatchRules, PatchState>(patchLogic);

describe("Tableau de brassage", () => {
  it("rules: 6 plans of 3 links with 6 distinct stations; backups are symmetric pairs", () => {
    const r = all[0]!.ctx.rules;
    expect(r.plans).toHaveLength(6);
    for (const plan of r.plans) {
      expect(plan).toHaveLength(3);
      expect(new Set(plan.flatMap((l) => [l.origin, l.dest])).size).toBe(6);
    }
    for (const s of STATIONS) {
      expect(r.backup[s]).not.toBe(s);
      expect(r.backup[r.backup[s]]).toBe(s);
    }
  });

  it("board: 5 + 5 distinct stations, expected stations present and never crossed out", () => {
    for (const c of all) {
      const s = c.state;
      expect(new Set([...s.origins, ...s.dests]).size).toBe(10);
      expect(s.barred.length).toBeLessThanOrEqual(2);
      for (const link of expectedLinks(s, c.ctx)) {
        if (!link) continue;
        expect(s.origins).toContain(link.origin);
        expect(s.dests).toContain(link.dest);
        expect(s.barred).not.toContain(link.origin);
        expect(s.barred).not.toContain(link.dest);
      }
    }
  });

  it("broken seal: cord 3 must stay unplugged", () => {
    for (const c of all) {
      const links = expectedLinks(c.state, c.ctx);
      expect(links[2] === null).toBe(hasBrokenSeal(c.ctx.info));
    }
  });

  it("the solution solves without strike on 1000 seeds (from any pre-patching)", () => {
    for (const c of all) {
      const results = expectSolvable(patchLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("establishing a wrong patch is a strike and unplugs nothing", () => {
    for (const c of all.slice(0, 200)) {
      const sol = patchLogic.solution(c.state, c.ctx);
      // Same as the solution but swap the destinations of cords 1 and 2.
      const linkActs = sol.filter((a) => a.type === "jack" && a.row === "d");
      const [a, b] = linkActs as Array<{ type: "jack"; row: "d"; index: number }>;
      if (!a || !b) continue;
      const tampered = sol.map((x) => (x === a ? { ...a, index: b.index } : x === b ? { ...b, index: a.index } : x));
      const r = run(patchLogic, c.state, tampered, c.ctx);
      expect(r.results.at(-1)).toBe("strike");
      expect(r.state.cords.filter((cd) => cd.o !== null).length).toBeGreaterThan(0);
    }
  });

  it("picking up a half-plugged cord keeps its plugged end; putting it back unplugs it; release keeps all", () => {
    const c = all[5]!;
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 1 }, { type: "release" }], c.ctx).state;
    expect(s.held).toBeNull();
    expect(s.cords[0]!.o).toBe(1);
    s = run(patchLogic, s, [{ type: "take", cord: 0 }], c.ctx).state;
    expect(s.held).toBe(0);
    expect(s.cords[0]!.o).toBe(1);
    s = run(patchLogic, s, [{ type: "take", cord: 0 }], c.ctx).state;
    expect(s.held).toBeNull();
    expect(s.cords[0]!.o).toBeNull();
  });

  it("clicking a plugged jack pulls out that plug only, into the hand", () => {
    const c = all[6]!;
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 2 }, { type: "take", cord: 0 }, { type: "jack", row: "d", index: 3 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "jack", row: "d", index: 3 }], c.ctx).state;
    expect(s.cords[0]).toEqual({ o: 2, d: null });
    expect(s.held).toBe(0);
  });

  it("a jack holds only one cord, and 3 cords exist", () => {
    const c = all[3]!;
    expect(c.state.cords).toHaveLength(CORD_COUNT);
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }, { type: "take", cord: 1 }, { type: "take", cord: 1 }, { type: "take", cord: 2 }, { type: "take", cord: 2 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 0 }, { type: "take", cord: 1 }, { type: "jack", row: "o", index: 0 }], c.ctx).state;
    // Swap: the plug in hand takes the jack, the plug that was there comes into the hand.
    expect(s.cords[1]!.o).toBe(0);
    expect(s.cords[0]!.o).toBeNull();
    expect(s.cords.filter((c) => c.o === 0)).toHaveLength(1);
    expect(s.held).toBe(0);
  });

  it("a plug pulled from a jack goes back to it when the player leaves the board", () => {
    const c = all[6]!;
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 2 }, { type: "take", cord: 0 }, { type: "jack", row: "d", index: 3 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "jack", row: "d", index: 3 }, { type: "release" }], c.ctx).state;
    expect(s.cords[0]).toEqual({ o: 2, d: 3 });
    expect(s.held).toBeNull();
  });

  it("taking a hanging cord swaps it with the plug in hand, which goes to hang", () => {
    const c = all[6]!;
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }, { type: "take", cord: 1 }, { type: "take", cord: 1 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 2 }, { type: "take", cord: 0 }, { type: "jack", row: "d", index: 3 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "jack", row: "d", index: 3 }, { type: "take", cord: 1 }], c.ctx).state;
    expect(s.cords[0]).toEqual({ o: 2, d: null });
    expect(s.held).toBe(1);
  });

  it("a click in the void lets the plug in hand go, unplugged", () => {
    const c = all[6]!;
    let s = run(patchLogic, c.state, [{ type: "take", cord: 0 }, { type: "take", cord: 0 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "take", cord: 0 }, { type: "jack", row: "o", index: 2 }, { type: "take", cord: 0 }, { type: "jack", row: "d", index: 3 }], c.ctx).state;
    s = run(patchLogic, s, [{ type: "jack", row: "d", index: 3 }, { type: "drop" }], c.ctx).state;
    expect(s.cords[0]).toEqual({ o: 2, d: null });
    expect(s.held).toBeNull();
  });
});
