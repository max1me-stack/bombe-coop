import { hasBrokenSeal, lastDigit, MAX_CELLS } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";
import type { BombInfo } from "../../core/types";

/**
 * Barillet de détonateurs ★★ — a six-chamber steel barrel holding detonators.
 * Extract the active detonators in the order of their lot number. Extracting an inactive one, or an
 * active one out of sequence, is a strike (the detonator is removed anyway).
 */

export const CHAMBERS = 6;
export const ROMAN = ["I", "II", "III", "IV", "V", "VI"] as const;

export type Head = "hex" | "round" | "notched";
export const HEADS: readonly Head[] = ["hex", "round", "notched"];
export const HEAD_NAME: Record<Head, string> = { hex: "hexagonale", round: "ronde", notched: "crantée" };

export interface Detonator {
  head: Head;
  /** Engraved lot number, 100-999, distinct on one barrel. */
  lot: number;
}

export interface BarrelRules {
  /** Active head shape by number of cells (0..MAX_CELLS). */
  activeHead: Head[];
}

export interface BarrelState {
  /** Detonator in each chamber I..VI, or null when the chamber is empty. */
  chambers: (Detonator | null)[];
  /** Chamber under the extraction loupe (0..5). */
  loupe: number;
  extracted: boolean[];
  solved: boolean;
}

export type BarrelAction = { type: "turn"; dir: 1 | -1 } | { type: "extract" };

export function isActive(d: Detonator, info: BombInfo, rules: BarrelRules): boolean {
  return d.head === rules.activeHead[info.cells] || d.lot % 10 === lastDigit(info);
}

/** Chambers holding an active detonator, in extraction order. */
export function extractionOrder(chambers: (Detonator | null)[], ctx: ModuleCtx<BarrelRules>): number[] {
  const active = chambers.flatMap((d, i) => (d && isActive(d, ctx.info, ctx.rules) ? [i] : []));
  const lot = (i: number) => chambers[i]!.lot;
  const sign = hasBrokenSeal(ctx.info) ? -1 : 1;
  return active.sort((a, b) => sign * (lot(a) - lot(b)));
}

/** Next chamber to extract, or undefined when every active detonator is out. */
export function nextChamber(state: BarrelState, ctx: ModuleCtx<BarrelRules>): number | undefined {
  return extractionOrder(state.chambers, ctx).find((i) => !state.extracted[i]);
}

export const barrelLogic: ModuleLogic<BarrelRules, BarrelState, BarrelAction> = {
  id: "barrel",
  name: "Barillet de détonateurs",
  stars: 2,
  kind: "regular",

  rules(rng) {
    // Every shape appears at least once in the table.
    let activeHead: Head[];
    do activeHead = Array.from({ length: MAX_CELLS + 1 }, () => rng.pick(HEADS));
    while (!HEADS.every((h) => activeHead.includes(h)));
    return { activeHead };
  },

  generate(rng, info, rules) {
    const ctx = { info, rules };
    for (let attempt = 0; attempt < 10000; attempt++) {
      const empties = rng.int(0, 2);
      const emptySet = new Set(rng.sample([0, 1, 2, 3, 4, 5], empties));
      const lots = rng.sample(
        Array.from({ length: 900 }, (_, i) => i + 100),
        CHAMBERS,
      );
      const chambers = lots.map((lot, i) => (emptySet.has(i) ? null : { head: rng.pick(HEADS), lot }));
      const active = extractionOrder(chambers, ctx).length;
      if (active < 2 || active > 4) continue;
      // At least one inactive detonator, so the sorting really matters.
      if (chambers.every((d) => !d || isActive(d, info, rules))) continue;
      return { chambers, loupe: rng.int(0, CHAMBERS - 1), extracted: chambers.map(() => false), solved: false };
    }
    throw new Error("barrel: could not generate a barrel with 2 to 4 active detonators");
  },

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    if (action.type === "turn") {
      return { state: { ...state, loupe: (state.loupe + action.dir + CHAMBERS) % CHAMBERS }, result: "ok" };
    }
    const i = state.loupe;
    const d = state.chambers[i];
    if (!d || state.extracted[i]) return { state, result: "ok" }; // empty chamber: the pliers close on nothing
    const expected = nextChamber(state, ctx);
    const extracted = state.extracted.map((x, k) => x || k === i);
    const next = { ...state, extracted };
    // Inactive, or active but out of sequence: strike. The detonator is out anyway; an active one
    // leaves the sequence, which goes on with the next one (it cannot have been the last one left).
    if (i !== expected) return { state: next, result: "strike" };
    return nextChamber(next, ctx) === undefined ? { state: { ...next, solved: true }, result: "solved" } : { state: next, result: "ok" };
  },

  solution(state, ctx) {
    const actions: BarrelAction[] = [];
    let at = state.loupe;
    for (const target of extractionOrder(state.chambers, ctx)) {
      if (state.extracted[target]) continue;
      const fwd = (target - at + CHAMBERS) % CHAMBERS;
      const dir = fwd <= CHAMBERS / 2 ? 1 : -1;
      for (let k = 0; k < (dir === 1 ? fwd : CHAMBERS - fwd); k++) actions.push({ type: "turn", dir });
      actions.push({ type: "extract" });
      at = target;
    }
    return actions;
  },
};
