import type { DifficultyConfig, DifficultyId } from "./types";

export const DIFFICULTIES: readonly DifficultyConfig[] = [
  { id: "recrue", label: "Recrue", digit: 1, modules: 3, needy: 0, timeSeconds: 300, maxStrikes: 3 },
  { id: "operateur", label: "Opérateur", digit: 2, modules: 5, needy: 1, timeSeconds: 300, maxStrikes: 3 },
  { id: "veteran", label: "Vétéran", digit: 3, modules: 8, needy: 1, timeSeconds: 360, maxStrikes: 3 },
  { id: "sectionD", label: "Section D", digit: 4, modules: 11, needy: 2, timeSeconds: 420, maxStrikes: 2 },
];

export function getDifficulty(id: DifficultyId): DifficultyConfig {
  const d = DIFFICULTIES.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown difficulty ${id}`);
  return d;
}

export function difficultyFromDigit(digit: number): DifficultyConfig | undefined {
  return DIFFICULTIES.find((x) => x.digit === digit);
}
