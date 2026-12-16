import { MODULE_LOGICS, getLogic } from "../modules/logicRegistry";
import { DRAW_RULES, drawModules } from "./draw";
import { generateBombInfo } from "./info";
import { instanceRng, rulesRng } from "./module";
import { Rng } from "./rng";
import type { Bomb, GameCode, Slot, SlotContent } from "./types";

export * from "./info";

/** 3 columns × 2 rows per face: 12 slots, 11 usable (timer on front 0). */
export const SLOT_COLUMNS = 3;
export const SLOT_ROWS = 2;
export const SLOTS_PER_FACE = SLOT_COLUMNS * SLOT_ROWS;

/**
 * Needy modules by level: Opérateur always gets the radio, Vétéran one of the two at random,
 * Section D both (docs/MODULES.md §12).
 */
export function drawNeedy(rng: Rng, count: number, level: string): string[] {
  const all = MODULE_LOGICS.filter((m) => m.kind === "needy").map((m) => m.id);
  if (count <= 0 || !all.length) return [];
  if (level === "operateur" && all.includes("radio")) return ["radio"];
  return rng.shuffle(all).slice(0, count);
}

/**
 * Lays out the slots. Front slot 0 always holds the timer.
 * Regular modules are numbered 0..n-1 in slot order (front then back), needy ones separately.
 */
export function generateSlots(rng: Rng, moduleIds: string[], needyIds: string[]): Slot[] {
  const total = moduleIds.length + needyIds.length;
  const capacity = SLOTS_PER_FACE * 2 - 1;
  if (total > capacity) throw new Error(`Too many modules (${total}) for ${capacity} slots`);

  const contents = rng.shuffle([
    ...moduleIds.map((moduleId) => ({ moduleId, needy: false })),
    ...needyIds.map((moduleId) => ({ moduleId, needy: true })),
  ]);

  const useBack = total > SLOTS_PER_FACE - 1;
  const positions = Array.from({ length: SLOTS_PER_FACE }, (_, i) => i);
  const frontFree = rng.shuffle(positions.slice(1)); // 0 = timer
  const backFree = rng.shuffle(positions);
  // Spread modules over both faces when the back is used, so the front stays busy.
  const frontCount = useBack ? Math.min(SLOTS_PER_FACE - 1, Math.ceil(total / 2) + 1) : total;
  const frontPositions = new Set(frontFree.slice(0, frontCount));
  const backPositions = new Set(backFree.slice(0, total - frontCount));

  let next = 0;
  let regular = 0;
  let needy = 0;
  const take = (): SlotContent => {
    const c = contents[next++];
    if (!c) throw new Error("slot layout overflow");
    return { kind: "module", moduleId: c.moduleId, needy: c.needy, index: c.needy ? needy++ : regular++ };
  };
  const slots: Slot[] = [];
  for (let p = 0; p < SLOTS_PER_FACE; p++) {
    slots.push({ face: "front", position: p, content: p === 0 ? { kind: "timer" } : frontPositions.has(p) ? take() : { kind: "empty" } });
  }
  if (useBack) {
    for (let p = 0; p < SLOTS_PER_FACE; p++) {
      slots.push({ face: "back", position: p, content: backPositions.has(p) ? take() : { kind: "empty" } });
    }
  }
  return slots;
}

export function generateBomb(game: GameCode): Bomb {
  const root = new Rng(game.bombSeed);
  const rulesRoot = new Rng(game.rulesSeed);
  const info = generateBombInfo(root.derive("info"));
  const d = game.difficulty;
  const pool = MODULE_LOGICS.filter((m) => m.kind === "regular").map((m) => ({ id: m.id, stars: m.stars }));
  const moduleIds = drawModules(root.derive("draw"), d.modules, DRAW_RULES[d.id], pool);
  const needyIds = drawNeedy(root.derive("needy"), d.needy, d.id);
  const slots = generateSlots(root.derive("slots"), moduleIds, needyIds);

  const regular = slots.flatMap((s) => (s.content.kind === "module" && !s.content.needy ? [s.content] : []));
  regular.sort((a, b) => a.index - b.index);
  const moduleStates = regular.map((c) => {
    const logic = getLogic(c.moduleId);
    return logic.generate(instanceRng(root, c.moduleId, c.index), info, logic.rules(rulesRng(rulesRoot, c.moduleId)));
  });
  const needy = slots.flatMap((s) => (s.content.kind === "module" && s.content.needy ? [s.content] : []));
  needy.sort((a, b) => a.index - b.index);
  const needyStates = needy.map((c) => {
    const logic = getLogic(c.moduleId);
    return logic.generate(root.derive(`needy:${c.moduleId}:${c.index}`), info, logic.rules(rulesRng(rulesRoot, c.moduleId)));
  });
  return { game, info, slots, moduleStates, needyStates };
}

/** Rules of a module for this game (same object for the manual and the checks). */
export function moduleRules(game: GameCode, moduleId: string): unknown {
  return getLogic(moduleId).rules(rulesRng(new Rng(game.rulesSeed), moduleId));
}
