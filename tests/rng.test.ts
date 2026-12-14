import { describe, expect, it } from "vitest";
import { Rng, hashString } from "../src/core/rng";

describe("Rng", () => {
  it("same seed gives the same sequence", () => {
    const a = new Rng("K7RX-31");
    const b = new Rng("K7RX-31");
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("different seeds give different sequences", () => {
    const a = new Rng("AAAA-10");
    const b = new Rng("AAAB-10");
    expect(a.next()).not.toEqual(b.next());
  });

  it("next() stays in [0, 1)", () => {
    const r = new Rng("range");
    for (let i = 0; i < 10_000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("int() is inclusive and covers the whole range", () => {
    const r = new Rng("int");
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = r.int(2, 6);
      expect(x).toBeGreaterThanOrEqual(2);
      expect(x).toBeLessThanOrEqual(6);
      seen.add(x);
    }
    expect([...seen].sort()).toEqual([2, 3, 4, 5, 6]);
  });

  it("shuffle() keeps the same elements and does not mutate", () => {
    const r = new Rng("shuffle");
    const src = [1, 2, 3, 4, 5, 6, 7];
    const out = r.shuffle(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect([...out].sort()).toEqual(src);
  });

  it("sample() returns distinct items", () => {
    const r = new Rng("sample");
    const out = r.sample([1, 2, 3, 4, 5, 6, 7, 8, 9], 4);
    expect(new Set(out).size).toBe(4);
  });

  it("derive() is deterministic and independent from the parent's position", () => {
    const a = new Rng("root");
    const b = new Rng("root");
    b.next();
    b.next();
    expect(a.derive("wires:0").next()).toEqual(b.derive("wires:0").next());
    expect(a.derive("wires:0").next()).not.toEqual(a.derive("wires:1").next());
  });

  it("hashString is stable", () => {
    expect(hashString("Section D")).toBe(hashString("Section D"));
    expect(hashString("a")).not.toBe(hashString("b"));
  });
});
