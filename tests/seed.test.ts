import { describe, expect, it } from "vitest";
import { DIFFICULTIES, getDifficulty } from "../src/core/difficulty";
import { CODE_ALPHABET, FIXED_RULES_SEED, generateCode, normalizeCode, parseCode } from "../src/core/seed";

describe("game code", () => {
  it("generates codes that parse back to the same settings", () => {
    let i = 0;
    const fakeRandom = (max: number) => i++ % max;
    for (const d of DIFFICULTIES) {
      for (const fixed of [false, true]) {
        const g = generateCode(d, fixed, fakeRandom);
        expect(g.code).toMatch(/^[A-Z2-9]{4}-[1-4][01]$/);
        const back = parseCode(g.code);
        expect(back).not.toBeNull();
        expect(back!.difficulty.id).toBe(d.id);
        expect(back!.fixedManual).toBe(fixed);
        expect(back!.bombSeed).toBe(g.bombSeed);
        expect(back!.rulesSeed).toBe(g.rulesSeed);
      }
    }
  });

  it("alphabet has no confusable characters", () => {
    for (const c of "OI01") expect(CODE_ALPHABET).not.toContain(c);
  });

  it("is tolerant to how the Expert types it", () => {
    expect(normalizeCode(" k7rx 3o ")).toBe("K7RX-30");
    expect(parseCode("k7rx30")?.code).toBe("K7RX-30");
    expect(parseCode("K7RX-31")?.fixedManual).toBe(true);
  });

  it("rejects invalid codes", () => {
    expect(parseCode("")).toBeNull();
    expect(parseCode("K7RX-50")).toBeNull(); // no difficulty 5
    expect(parseCode("K7RX-32")).toBeNull(); // mode must be 0/1
    expect(parseCode("K1RX-30")).toBeNull(); // 1 not in alphabet
    expect(parseCode("K7RXY-30")).toBeNull();
  });

  it("fixed manual uses a constant rules seed, otherwise rules change with the code", () => {
    expect(parseCode("AAAA-11")!.rulesSeed).toBe(FIXED_RULES_SEED);
    expect(parseCode("BBBB-11")!.rulesSeed).toBe(FIXED_RULES_SEED);
    expect(parseCode("AAAA-10")!.rulesSeed).not.toBe(parseCode("BBBB-10")!.rulesSeed);
  });

  it("difficulty table matches the spec", () => {
    expect(getDifficulty("recrue")).toMatchObject({ modules: 3, needy: 0, timeSeconds: 300, maxStrikes: 3 });
    expect(getDifficulty("sectionD")).toMatchObject({ modules: 11, needy: 2, timeSeconds: 420, maxStrikes: 2 });
  });
});
