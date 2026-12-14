import { Rng } from "./rng";
import type { Bomb, BombInfo, GameCode, Seal, Slot } from "./types";

/** Matricule characters: no O or I (confusable with 0 and 1). */
export const MATRICULE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const MATRICULE_DIGITS = "0123456789";
/** Vowels as defined by the manual (O and I never appear). */
export const MATRICULE_VOWELS = "AEUY";

/** Invented factory names (no real company or place). */
export const FACTORIES = ["VORNAK", "MERIVAL", "OSTRADE", "KALVEN", "TREVANE", "BRESSOLT"] as const;

export const MAX_CELLS = 4;
export const MAX_SEALS = 3;
export const YEAR_MIN = 1961;
export const YEAR_MAX = 1974;
/** 3 columns × 2 rows per face: 12 slots, 11 usable (timer on front 0). */
export const SLOT_COLUMNS = 3;
export const SLOT_ROWS = 2;
export const SLOTS_PER_FACE = SLOT_COLUMNS * SLOT_ROWS;

export function generateBombInfo(rng: Rng): BombInfo {
  const pool = MATRICULE_LETTERS + MATRICULE_DIGITS;
  let matricule = "";
  for (let i = 0; i < 5; i++) matricule += rng.pick([...pool]);
  matricule += rng.pick([...MATRICULE_DIGITS]);

  const sealCount = rng.int(0, MAX_SEALS);
  const sealNumbers = rng.sample([1, 2, 3, 4, 5, 6, 7, 8, 9], sealCount);
  const seals: Seal[] = sealNumbers.map((number) => ({ number, broken: rng.chance(0.4) }));

  return {
    matricule,
    cells: rng.int(0, MAX_CELLS),
    seals,
    plate: { factory: rng.pick(FACTORIES), year: rng.int(YEAR_MIN, YEAR_MAX) },
  };
}

/**
 * Lays out the slots. Front slot 0 always holds the timer.
 * Modules fill the front first, then the back. Real module ids come in step 2;
 * for now each module slot carries a placeholder id.
 */
export function generateSlots(rng: Rng, game: GameCode): Slot[] {
  const { modules, needy } = game.difficulty;
  const total = modules + needy;
  const capacity = SLOTS_PER_FACE * 2 - 1;
  if (total > capacity) throw new Error(`Too many modules (${total}) for ${capacity} slots`);

  const contents: Array<{ needy: boolean }> = rng.shuffle([
    ...Array.from({ length: modules }, () => ({ needy: false })),
    ...Array.from({ length: needy }, () => ({ needy: true })),
  ]);

  const useBack = total > SLOTS_PER_FACE - 1;
  const positions = Array.from({ length: SLOTS_PER_FACE }, (_, i) => i);
  const frontFree = rng.shuffle(positions.slice(1)); // 0 = timer
  const backFree = rng.shuffle(positions);
  // Spread modules over both faces when the back is used, so the front stays busy.
  const frontCount = useBack ? Math.min(SLOTS_PER_FACE - 1, Math.ceil(total / 2) + 1) : total;
  const frontPositions = new Set(frontFree.slice(0, frontCount));
  const backPositions = new Set(backFree.slice(0, total - frontCount));

  const slots: Slot[] = [];
  let next = 0;
  let index = 0;
  const take = () => {
    const c = contents[next++];
    if (!c) throw new Error("slot layout overflow");
    return { kind: "module" as const, moduleId: c.needy ? "placeholder-needy" : "placeholder", index: index++, needy: c.needy };
  };
  for (let p = 0; p < SLOTS_PER_FACE; p++) {
    slots.push({
      face: "front",
      position: p,
      content: p === 0 ? { kind: "timer" } : frontPositions.has(p) ? take() : { kind: "empty" },
    });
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
  return {
    game,
    info: generateBombInfo(root.derive("info")),
    slots: generateSlots(root.derive("slots"), game),
  };
}

// --- Helpers the manual rules will rely on ---

export const lastDigit = (info: BombInfo): number => Number(info.matricule.at(-1));
export const hasVowel = (info: BombInfo): boolean => [...info.matricule].some((c) => MATRICULE_VOWELS.includes(c));
export const hasBrokenSeal = (info: BombInfo): boolean => info.seals.some((s) => s.broken);
