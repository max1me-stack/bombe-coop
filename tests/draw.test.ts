import { describe, expect, it } from "vitest";
import { DRAW_RULES, drawModules, type PoolEntry } from "../src/core/draw";
import { DIFFICULTIES } from "../src/core/difficulty";
import { Rng } from "../src/core/rng";

/** The full design (docs/MODULES.md): 2 ★, 7 ★★, 2 ★★★. */
const FULL_POOL: PoolEntry[] = [
  { id: "a1", stars: 1 }, { id: "a2", stars: 1 },
  { id: "b1", stars: 2 }, { id: "b2", stars: 2 }, { id: "b3", stars: 2 }, { id: "b4", stars: 2 },
  { id: "b5", stars: 2 }, { id: "b6", stars: 2 }, { id: "b7", stars: 2 },
  { id: "c1", stars: 3 }, { id: "c2", stars: 3 },
];
const starsOf = (id: string) => FULL_POOL.find((p) => p.id === id)!.stars;

describe("module draw (full pool)", () => {
  for (const d of DIFFICULTIES) {
    it(`${d.label}: ${d.modules} modules within the level rules`, () => {
      const rules = DRAW_RULES[d.id];
      for (let i = 0; i < 500; i++) {
        const ids = drawModules(new Rng(`${d.id}-${i}`), d.modules, rules, FULL_POOL);
        expect(ids).toHaveLength(d.modules);
        const counts = new Map<string, number>();
        for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
        for (const [id, n] of counts) {
          expect(starsOf(id)).toBeLessThanOrEqual(rules.maxStars);
          expect(n).toBeLessThanOrEqual(rules.maxCopies);
          if (n > 1) expect(rules.duplicable).toContain(starsOf(id));
        }
        for (const s of [1, 2, 3] as const) {
          const max = rules.maxPerStars[s];
          if (max !== undefined) expect(ids.filter((id) => starsOf(id) === s).length).toBeLessThanOrEqual(max);
        }
        // Distinct first: with 11 designed modules, levels up to 8 modules never need a duplicate.
        if (d.modules <= 8 && d.id !== "recrue") expect(new Set(ids).size).toBe(ids.length);
      }
    });
  }

  it("Recrue never gets a ★★★, Section D may get both", () => {
    const seen3 = new Set<number>();
    for (let i = 0; i < 300; i++) {
      expect(drawModules(new Rng(`r-${i}`), 3, DRAW_RULES.recrue, FULL_POOL).some((id) => starsOf(id) === 3)).toBe(false);
      seen3.add(drawModules(new Rng(`s-${i}`), 9, DRAW_RULES.sectionD, FULL_POOL).filter((id) => starsOf(id) === 3).length);
    }
    expect(seen3.has(2)).toBe(true);
  });
});

describe("module draw (small pool, during development)", () => {
  it("still fills every level with the 3 first modules", () => {
    const pool: PoolEntry[] = [
      { id: "dial", stars: 1 },
      { id: "patch", stars: 1 },
      { id: "breakers", stars: 2 },
    ];
    for (const d of DIFFICULTIES) {
      const ids = drawModules(new Rng(d.id), d.modules, DRAW_RULES[d.id], pool);
      expect(ids).toHaveLength(d.modules);
      if (d.id === "recrue") expect(ids.filter((x) => x === "breakers").length).toBeLessThanOrEqual(1);
    }
  });
});
