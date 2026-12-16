import { describe, expect, it } from "vitest";
import { FACTORIES, generateBomb, moduleRules, MATRICULE_DIGITS, MAX_CELLS, MAX_SEALS, SLOTS_PER_FACE, YEAR_MAX, YEAR_MIN } from "../src/core/bomb";
import { DIFFICULTIES } from "../src/core/difficulty";
import { CODE_ALPHABET, parseCode } from "../src/core/seed";
import { Rng } from "../src/core/rng";

function randomCodes(n: number): string[] {
  const r = new Rng("test-codes");
  return Array.from({ length: n }, () => {
    let body = "";
    for (let i = 0; i < 4; i++) body += r.pick([...CODE_ALPHABET]);
    return `${body}-${r.int(1, 4)}${r.int(0, 1)}`;
  });
}

describe("bomb generation", () => {
  it("same code → same bomb", () => {
    const g = parseCode("K7RX-30")!;
    expect(generateBomb(g)).toEqual(generateBomb(g));
  });

  it("different codes usually give different matricules", () => {
    const set = new Set(randomCodes(200).map((c) => generateBomb(parseCode(c)!).info.matricule));
    expect(set.size).toBeGreaterThan(190);
  });

  it("external info respects the spec on 1000 codes", () => {
    for (const c of randomCodes(1000)) {
      const { info } = generateBomb(parseCode(c)!);
      expect(info.matricule).toMatch(/^[A-Z0-9]{5}[0-9]$/);
      expect(info.matricule).not.toMatch(/[OI]/);
      expect(MATRICULE_DIGITS).toContain(info.matricule.at(-1));
      expect(info.cells).toBeGreaterThanOrEqual(0);
      expect(info.cells).toBeLessThanOrEqual(MAX_CELLS);
      expect(info.seals.length).toBeLessThanOrEqual(MAX_SEALS);
      expect(new Set(info.seals.map((s) => s.number)).size).toBe(info.seals.length);
      expect(FACTORIES).toContain(info.plate.factory);
      expect(info.plate.year).toBeGreaterThanOrEqual(YEAR_MIN);
      expect(info.plate.year).toBeLessThanOrEqual(YEAR_MAX);
    }
  });

  it("slot layout: timer on front 0, right number of modules, no overflow", () => {
    for (const c of randomCodes(1000)) {
      const bomb = generateBomb(parseCode(c)!);
      const d = bomb.game.difficulty;
      expect(bomb.slots.find((s) => s.face === "front" && s.position === 0)?.content.kind).toBe("timer");
      const mods = bomb.slots.flatMap((s) => (s.content.kind === "module" ? [s.content] : []));
      expect(mods.filter((m) => !m.needy)).toHaveLength(d.modules);
      expect(mods.filter((m) => m.needy)).toHaveLength(d.needy);
      const regular = mods.filter((m) => !m.needy).map((m) => m.index).sort((a, b) => a - b);
      expect(regular).toEqual(Array.from({ length: d.modules }, (_, i) => i));
      expect(bomb.moduleStates).toHaveLength(d.modules);
      const keys = bomb.slots.map((s) => `${s.face}:${s.position}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("back face only when the front is full", () => {
    for (const d of DIFFICULTIES) {
      const bomb = generateBomb(parseCode(`ABCD-${d.digit}0`)!);
      const hasBack = bomb.slots.some((s) => s.face === "back");
      expect(hasBack).toBe(d.modules + d.needy > SLOTS_PER_FACE - 1);
    }
  });
});

describe("needy modules", () => {
  it("Opérateur: the radio; Vétéran: one of the two; Section D: both; Recrue: none", () => {
    const seenVeteran = new Set<string>();
    for (const c of randomCodes(400)) {
      const g = parseCode(c)!;
      const bomb = generateBomb(g);
      const needy = bomb.slots.flatMap((s) => (s.content.kind === "module" && s.content.needy ? [s.content.moduleId] : []));
      expect(bomb.needyStates).toHaveLength(needy.length);
      expect(needy).toHaveLength(g.difficulty.needy);
      if (g.difficulty.id === "operateur") expect(needy).toEqual(["radio"]);
      if (g.difficulty.id === "veteran") seenVeteran.add(needy[0]!);
      if (g.difficulty.id === "sectionD") expect([...needy].sort()).toEqual(["radiation", "radio"]);
    }
    expect([...seenVeteran].sort()).toEqual(["radiation", "radio"]);
  });
});

describe("fixed manual", () => {
  it("every module, needy ones included, has the same rules on every fixed-manual game, and different ones otherwise", async () => {
    const { MODULE_LOGICS } = await import("../src/modules/logicRegistry");
    const a = parseCode("K7RX-21")!;
    const b = parseCode("MPZ3-41")!;
    const c = parseCode("K7RX-20")!;
    const d = parseCode("MPZ3-40")!;
    for (const m of MODULE_LOGICS) {
      expect(moduleRules(a, m.id), m.id).toEqual(moduleRules(b, m.id));
      expect(moduleRules(c, m.id), m.id).not.toEqual(moduleRules(d, m.id));
    }
  });
});
