import { describe, expect, it } from "vitest";
import { decode, expectedRow, rowKey, tapeLogic, tapeRows, WORDS, SYMBOLS, type TapeRules, type TapeState } from "../../src/modules/tape/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<TapeRules, TapeState>(tapeLogic);

describe("Lecteur de bande perforée", () => {
  it("the D-5 code is a permutation of the 32 patterns", () => {
    for (const c of all.slice(0, 100)) {
      expect(new Set(Object.values(c.ctx.rules.code)).size).toBe(32);
      expect(Object.keys(c.ctx.rules.code).sort().join("")).toBe([...SYMBOLS].sort().join(""));
    }
  });

  it("20 words of 5 letters, all distinct", () => {
    expect(new Set(WORDS).size).toBe(20);
    for (const w of WORDS) expect(w).toMatch(/^[A-Z]{5}$/);
  });

  it("a tape read the right way gives the word; read the wrong way, never another word of the list", () => {
    for (const c of all.slice(0, 200)) {
      for (const w of WORDS) {
        expect(decode(tapeRows({ word: w, reversed: false }, c.ctx.rules), c.ctx.rules)).toBe(w);
        const misread = decode(tapeRows({ word: w, reversed: true }, c.ctx.rules), c.ctx.rules);
        if (misread !== w) expect(WORDS as readonly string[]).not.toContain(misread);
      }
    }
  });

  it("the answer row is never blank, and the solution solves without strike on 1000 seeds", () => {
    for (const c of all) {
      expect(expectedRow(c.state, c.ctx.rules).some(Boolean)).toBe(true);
      const results = expectSolvable(tapeLogic, c);
      expect(results.at(-1)).toBe("solved");
      expect(results).not.toContain("strike");
    }
  });

  it("a wrong row strikes, is kept as cut, and the keys come back up", () => {
    const c = all[3]!;
    const target = expectedRow(c.state, c.ctx.rules);
    const wrongChannel = target.findIndex((h) => h) === 0 ? 1 : 0;
    const r = run(tapeLogic, c.state, [...target.flatMap((h, i) => (h ? [{ type: "key", channel: i }] : [])), { type: "key", channel: wrongChannel }, { type: "punch" }], c.ctx);
    expect(r.results.at(-1)).toBe("strike");
    expect(r.state.keys.some(Boolean)).toBe(false);
    expect(r.state.punched).toHaveLength(1);
    expect(rowKey(r.state.punched[0]!.row)).not.toBe(rowKey(target));
  });

  it("punching with no key down does nothing; the crank wraps over 6 positions", () => {
    const c = all[4]!;
    expect(run(tapeLogic, c.state, [{ type: "punch" }], c.ctx).results).toEqual(["ok"]);
    expect(run(tapeLogic, c.state, [{ type: "crank", delta: -1 }], c.ctx).state.cursor).toBe(5);
  });
});
