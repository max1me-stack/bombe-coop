import { hasBrokenSeal, lastDigit } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";

/**
 * Cadran de liaison ★ — rotary dial.
 * The code name on the label gives 2 digits (directory), then the call-sign digit,
 * then the last digit of the matricule. Reversed if a seal is broken.
 */

/** Pairs that sound alike on purpose: the Defuser has to spell them. */
export const CODE_NAMES = [
  "MARNE", "MARGE",
  "ORION", "ORIEL",
  "SILEX", "SILÈNE",
  "BRUME", "BRUNE",
  "CORAIL", "CORAL",
  "TOUNDRA", "TUNDRA",
  "PIVERT", "PIVOINE",
  "GRIVE", "GRÈVE",
] as const;
export type CodeName = (typeof CODE_NAMES)[number];

export interface DialRules {
  /** Directory: code name → 2-digit number (10-99), all distinct. */
  directory: Record<CodeName, number>;
}

export interface DialState {
  codeName: CodeName;
  callDigit: number;
  offHook: boolean;
  dialed: number[];
  solved: boolean;
}

export type DialAction = { type: "hook" } | { type: "dial"; digit: number };

export function expectedNumber(state: Pick<DialState, "codeName" | "callDigit">, ctx: ModuleCtx<DialRules>): number[] {
  const dir = ctx.rules.directory[state.codeName];
  const digits = [Math.floor(dir / 10), dir % 10, state.callDigit, lastDigit(ctx.info)];
  return hasBrokenSeal(ctx.info) ? digits.reverse() : digits;
}

export const dialLogic: ModuleLogic<DialRules, DialState, DialAction> = {
  id: "dial",
  name: "Cadran de liaison",
  stars: 1,
  kind: "regular",

  rules(rng) {
    const numbers = rng.sample(
      Array.from({ length: 90 }, (_, i) => i + 10),
      CODE_NAMES.length,
    );
    const directory = Object.fromEntries(CODE_NAMES.map((n, i) => [n, numbers[i]])) as Record<CodeName, number>;
    return { directory };
  },

  generate(rng) {
    return { codeName: rng.pick(CODE_NAMES), callDigit: rng.int(0, 9), offHook: false, dialed: [], solved: false };
  },

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    if (action.type === "dial") {
      // Dialling with the handset on its cradle does nothing.
      if (!state.offHook || action.digit < 0 || action.digit > 9) return { state, result: "ok" };
      return { state: { ...state, dialed: [...state.dialed, action.digit] }, result: "ok" };
    }
    // Hook
    if (!state.offHook) return { state: { ...state, offHook: true, dialed: [] }, result: "ok" };
    // Hanging up sends the number. Hanging up without dialling is harmless.
    if (state.dialed.length === 0) return { state: { ...state, offHook: false }, result: "ok" };
    const expected = expectedNumber(state, ctx);
    const ok = state.dialed.length === expected.length && state.dialed.every((d, i) => d === expected[i]);
    if (ok) return { state: { ...state, offHook: false, solved: true }, result: "solved" };
    return { state: { ...state, offHook: false, dialed: [] }, result: "strike" };
  },

  solution(state, ctx) {
    // From an off-hook state, hang up first (this may cost a strike if digits were already dialled).
    const reset: DialAction[] = state.offHook ? [{ type: "hook" }] : [];
    return [
      ...reset,
      { type: "hook" },
      ...expectedNumber(state, ctx).map((digit): DialAction => ({ type: "dial", digit })),
      { type: "hook" },
    ];
  },
};
