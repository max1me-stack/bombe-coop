import { describe, expect, it } from "vitest";
import { generateBomb, moduleRules } from "../src/core/bomb";
import { getLogic, MODULE_LOGICS } from "../src/modules/logicRegistry";
import { CODE_ALPHABET, parseCode } from "../src/core/seed";
import { Rng } from "../src/core/rng";

/** Whole bombs, every level, every module: each one solves with its own solution and no strike. */
describe("full bombs", () => {
  it("every module of 400 bombs (all levels, both manual modes) solves without a strike", () => {
    const r = new Rng("full-bombs");
    const seen = new Set<string>();
    for (let n = 0; n < 400; n++) {
      let body = "";
      for (let i = 0; i < 4; i++) body += r.pick([...CODE_ALPHABET]);
      const game = parseCode(`${body}-${(n % 4) + 1}${n % 2}`)!;
      const bomb = generateBomb(game);
      for (const slot of bomb.slots) {
        if (slot.content.kind !== "module" || slot.content.needy) continue;
        const { moduleId, index } = slot.content;
        seen.add(moduleId);
        const logic = getLogic(moduleId);
        const ctx = { info: bomb.info, rules: moduleRules(game, moduleId) };
        let state = bomb.moduleStates[index];
        const results: string[] = [];
        for (const a of logic.solution(state, ctx)) {
          const res = logic.apply(state, a, ctx);
          state = res.state;
          results.push(res.result);
        }
        expect(results, `${game.code} ${moduleId}`).not.toContain("strike");
        expect(results.at(-1), `${game.code} ${moduleId}`).toBe("solved");
      }
    }
    // Every implemented module came up at least once.
    expect([...seen].sort()).toEqual(MODULE_LOGICS.filter((m) => m.kind === "regular").map((m) => m.id).sort());
  });
});
