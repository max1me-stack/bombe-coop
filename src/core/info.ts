import type { Rng } from "./rng";
import type { BombInfo, Seal } from "./types";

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

// --- Helpers the manual rules rely on ---

export const lastDigit = (info: BombInfo): number => Number(info.matricule.at(-1));
export const hasVowel = (info: BombInfo): boolean => [...info.matricule].some((c) => MATRICULE_VOWELS.includes(c));
export const hasBrokenSeal = (info: BombInfo): boolean => info.seals.some((s) => s.broken);
