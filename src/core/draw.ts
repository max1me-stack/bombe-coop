import type { Stars } from "./module";
import type { Rng } from "./rng";
import type { DifficultyId } from "./types";

/** Which modules a level may draw (SPEC §9). */
export interface DrawRules {
  /** Highest difficulty allowed. */
  maxStars: Stars;
  /** Max number of instances per star level (undefined = no limit). */
  maxPerStars: Partial<Record<Stars, number>>;
  /** Star levels that may appear twice. */
  duplicable: Stars[];
  /** Max copies of one module. */
  maxCopies: number;
}

export const DRAW_RULES: Record<DifficultyId, DrawRules> = {
  recrue: { maxStars: 2, maxPerStars: { 2: 1, 3: 0 }, duplicable: [1], maxCopies: 2 },
  operateur: { maxStars: 2, maxPerStars: { 3: 0 }, duplicable: [1, 2], maxCopies: 2 },
  veteran: { maxStars: 3, maxPerStars: { 3: 1 }, duplicable: [1, 2], maxCopies: 2 },
  sectionD: { maxStars: 3, maxPerStars: { 3: 2 }, duplicable: [1, 2, 3], maxCopies: 2 },
};

export interface PoolEntry {
  id: string;
  stars: Stars;
}

/**
 * Draws `count` module ids for a level.
 * 1. distinct modules first; 2. allowed duplicates; 3. while few modules exist,
 * the easiest allowed modules may exceed `maxCopies` (temporary, until every module is built).
 */
export function drawModules(rng: Rng, count: number, rules: DrawRules, pool: readonly PoolEntry[]): string[] {
  const allowed = pool.filter((m) => m.stars <= rules.maxStars);
  const picked: PoolEntry[] = [];
  const copies = (id: string) => picked.filter((p) => p.id === id).length;
  const starCount = (s: Stars) => picked.filter((p) => p.stars === s).length;
  const starOk = (m: PoolEntry) => starCount(m.stars) < (rules.maxPerStars[m.stars] ?? Infinity);

  for (const m of rng.shuffle(allowed)) {
    if (picked.length >= count) break;
    if (starOk(m)) picked.push(m);
  }
  while (picked.length < count) {
    const candidates = allowed.filter((m) => rules.duplicable.includes(m.stars) && copies(m.id) < rules.maxCopies && starOk(m));
    if (candidates.length === 0) break;
    picked.push(rng.pick(candidates));
  }
  while (picked.length < count) {
    const minStars = Math.min(...allowed.filter(starOk).map((m) => m.stars));
    const candidates = allowed.filter((m) => m.stars === minStars && starOk(m));
    if (candidates.length === 0) throw new Error(`drawModules: cannot fill ${count} modules`);
    picked.push(rng.pick(candidates));
  }
  return rng.shuffle(picked.map((p) => p.id));
}
