import { difficultyFromDigit } from "./difficulty";
import type { DifficultyConfig, GameCode } from "./types";

/**
 * Game code format: `XXXX-DM`
 *  - XXXX : 4 characters from CODE_ALPHABET (the bomb seed)
 *  - D    : difficulty digit (1-4)
 *  - M    : 0 = rules change every game, 1 = fixed manual
 * The alphabet avoids O/0 and I/1 so the code is easy to dictate.
 */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const FIXED_RULES_SEED = "SECTION-D-MANUEL-FIXE";

/** Source of randomness for choosing a NEW code only (not game logic). */
export type RandomIndex = (maxExclusive: number) => number;

export const cryptoRandomIndex: RandomIndex = (maxExclusive) => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] as number) % maxExclusive;
};

export function generateCode(
  difficulty: DifficultyConfig,
  fixedManual: boolean,
  randomIndex: RandomIndex = cryptoRandomIndex,
): GameCode {
  let body = "";
  for (let i = 0; i < 4; i++) body += CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)];
  const parsed = parseCode(`${body}-${difficulty.digit}${fixedManual ? 1 : 0}`);
  if (!parsed) throw new Error("generateCode produced an invalid code");
  return parsed;
}

/** Accepts lowercase, spaces, missing dash, and common look-alikes (O→0 is not in the alphabet). */
export function normalizeCode(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[\s\-_.]/g, "")
    .replace(/O/g, "0")
    .replace(/I/g, "1");
  if (clean.length !== 6) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

export function parseCode(raw: string): GameCode | null {
  const code = normalizeCode(raw);
  const match = /^([A-Z2-9]{4})-([1-4])([01])$/.exec(code);
  if (!match) return null;
  const [, body, d, m] = match as unknown as [string, string, string, string];
  if ([...body].some((c) => !CODE_ALPHABET.includes(c))) return null;
  const difficulty = difficultyFromDigit(Number(d));
  if (!difficulty) return null;
  const fixedManual = m === "1";
  return {
    code,
    difficulty,
    fixedManual,
    bombSeed: `bomb:${code}`,
    rulesSeed: fixedManual ? FIXED_RULES_SEED : `rules:${body}`,
  };
}
