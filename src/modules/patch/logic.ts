import { hasBrokenSeal } from "../../core/info";
import type { ModuleCtx, ModuleLogic } from "../../core/module";
import type { Rng } from "../../core/rng";

/**
 * Tableau de brassage ★ — patch board.
 * The first character of the matricule selects a plan of 3 links ORIGIN → DESTINATION.
 * Cord n°N makes link N. Crossed-out jacks are replaced by their backup station.
 * If a seal is broken, link 3 is not made: cord 3 stays unplugged.
 */

export const STATIONS = ["VIGIE", "DÉPÔT", "PC AVANT", "RELAIS 3", "BASE", "QUAI", "TOUR", "PONT", "CRÊTE", "ÉCLUSE"] as const;
export type Station = (typeof STATIONS)[number];

export const TRANCHES = ["A à D", "E à H", "J à M", "N à R", "S à V", "W à Z, ou un chiffre"] as const;
const TRANCHE_LETTERS = ["ABCD", "EFGH", "JKLM", "NPQR", "STUV", "WXYZ0123456789"];

export function trancheOf(firstChar: string): number {
  const i = TRANCHE_LETTERS.findIndex((s) => s.includes(firstChar));
  return i < 0 ? TRANCHE_LETTERS.length - 1 : i;
}

export interface Link {
  origin: Station;
  dest: Station;
}

export interface PatchRules {
  /** One plan per tranche: 3 links, 6 distinct stations. */
  plans: Link[][];
  /** Backup station, symmetric pairs. */
  backup: Record<Station, Station>;
}

export interface Cord {
  /** Index in the ORIGIN row, or null. */
  o: number | null;
  /** Index in the DESTINATION row, or null. */
  d: number | null;
}

export interface PatchState {
  origins: Station[];
  dests: Station[];
  barred: Station[];
  /** Cords n°1, 2, 3. */
  cords: Cord[];
  /** Cord currently in hand (UI), or null. */
  held: number | null;
  /** Jack the plug in hand was pulled from, if any: it goes back there when put down. */
  from?: { row: "o" | "d"; index: number } | null;
  solved: boolean;
}

export type PatchAction =
  | { type: "take"; cord: number }
  | { type: "jack"; row: "o" | "d"; index: number }
  | { type: "establish" }
  /** Put down the cord in hand without unplugging anything (the player left the board). */
  | { type: "release" }
  /** Click in the void: the plug in hand is let go where it is, i.e. back on its hook, unplugged. */
  | { type: "drop" };

export const CORD_COUNT = 3;

/** Empties the hand: a plug pulled from a jack goes back into it (if still free), else to its hook. */
function putDown(state: PatchState): PatchState {
  const { held, from } = state;
  if (held === null) return { ...state, from: null };
  let cords = state.cords;
  if (from && !cords.some((c) => c[from.row] === from.index) && cords[held]?.[from.row] === null) {
    cords = cords.map((c, i) => (i === held ? { ...c, [from.row]: from.index } : c));
  }
  return { ...state, cords, held: null, from: null };
}

/** Station each cord must link, after backups. `null` = cord must stay unplugged. */
export function expectedLinks(state: Pick<PatchState, "barred">, ctx: ModuleCtx<PatchRules>): Array<Link | null> {
  const plan = ctx.rules.plans[trancheOf(ctx.info.matricule[0] ?? "")] ?? [];
  const eff = (s: Station) => (state.barred.includes(s) ? ctx.rules.backup[s] : s);
  return plan.map((link, i) => (i === 2 && hasBrokenSeal(ctx.info) ? null : { origin: eff(link.origin), dest: eff(link.dest) }));
}

function generateRules(rng: Rng): PatchRules {
  const plans = TRANCHES.map(() => {
    const s = rng.sample(STATIONS, 6);
    return [0, 1, 2].map((i) => ({ origin: s[i] as Station, dest: s[i + 3] as Station }));
  });
  const shuffled = rng.shuffle(STATIONS);
  const backup = {} as Record<Station, Station>;
  for (let i = 0; i < shuffled.length; i += 2) {
    const a = shuffled[i] as Station;
    const b = shuffled[i + 1] as Station;
    backup[a] = b;
    backup[b] = a;
  }
  return { plans, backup };
}

function generateState(rng: Rng, ctx: ModuleCtx<PatchRules>): PatchState {
  const plan = ctx.rules.plans[trancheOf(ctx.info.matricule[0] ?? "")] ?? [];
  for (let attempt = 0; attempt < 500; attempt++) {
    const barred = rng.sample(STATIONS, rng.pick([0, 1, 1, 2]));
    const eff = (s: Station) => (barred.includes(s) ? ctx.rules.backup[s] : s);
    const effNames = plan.flatMap((l) => [eff(l.origin), eff(l.dest)]);
    // Every effective station must be usable and distinct.
    if (effNames.some((s) => barred.includes(s)) || new Set(effNames).size !== effNames.length) continue;
    // A crossed-out jack sits in the same row as its backup.
    const originRow = new Set<Station>();
    const destRow = new Set<Station>();
    for (const l of plan) {
      originRow.add(eff(l.origin));
      if (eff(l.origin) !== l.origin) originRow.add(l.origin);
      destRow.add(eff(l.dest));
      if (eff(l.dest) !== l.dest) destRow.add(l.dest);
    }
    if (originRow.size > 5 || destRow.size > 5 || [...originRow].some((s) => destRow.has(s))) continue;
    const rest = rng.shuffle(STATIONS.filter((s) => !originRow.has(s) && !destRow.has(s)));
    while (originRow.size < 5) originRow.add(rest.pop() as Station);
    while (destRow.size < 5) destRow.add(rest.pop() as Station);
    const origins = rng.shuffle([...originRow]);
    const dests = rng.shuffle([...destRow]);

    // Pre-patching: 0 to 2 cords already plugged, usually wrong.
    const cords: Cord[] = Array.from({ length: CORD_COUNT }, () => ({ o: null, d: null }));
    const pre = rng.sample([0, 1, 2], rng.pick([0, 1, 1, 2]));
    const freeO = rng.shuffle([0, 1, 2, 3, 4]);
    const freeD = rng.shuffle([0, 1, 2, 3, 4]);
    for (const c of pre) cords[c] = { o: freeO.pop() ?? null, d: freeD.pop() ?? null };

    return { origins, dests, barred, cords, held: null, solved: false };
  }
  throw new Error("patch: could not generate a feasible board");
}

function isCorrect(state: PatchState, ctx: ModuleCtx<PatchRules>): boolean {
  return expectedLinks(state, ctx).every((link, i) => {
    const c = state.cords[i];
    if (!c) return false;
    if (link === null) return c.o === null && c.d === null;
    return c.o !== null && c.d !== null && state.origins[c.o] === link.origin && state.dests[c.d] === link.dest;
  });
}

export const patchLogic: ModuleLogic<PatchRules, PatchState, PatchAction> = {
  id: "patch",
  name: "Tableau de brassage",
  stars: 1,
  kind: "regular",
  rules: generateRules,
  generate: (rng, info, rules) => generateState(rng, { info, rules }),

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    switch (action.type) {
      case "take": {
        // Taking a cord picks up its loose plug (an end already plugged stays plugged);
        // taking the held cord again puts it back on its hook, unplugged.
        if (state.held === action.cord) {
          const cords = state.cords.map((c, i) => (i === action.cord ? { o: null, d: null } : c));
          return { state: { ...state, cords, held: null, from: null }, result: "ok" };
        }
        // Swap: the plug in hand goes to hang where the clicked one was, the clicked one comes to hand.
        return { state: { ...state, held: action.cord, from: null }, result: "ok" };
      }
      case "release":
        return { state: putDown(state), result: "ok" };
      case "drop":
        return { state: { ...state, held: null, from: null }, result: "ok" };
      case "jack": {
        const key = action.row;
        const occupied = (s: PatchState) => s.cords.findIndex((c) => c[key] === action.index);
        const taken = occupied(state);
        if (taken >= 0 && state.held !== null && taken !== state.held && state.cords[state.held]?.[key] === null) {
          // Swap: the plug in hand goes into this jack, the plug that was there comes to hand.
          const held = state.held;
          const cords = state.cords.map((c, i) => (i === taken ? { ...c, [key]: null } : i === held ? { ...c, [key]: action.index } : c));
          return { state: { ...state, cords, held: taken, from: null }, result: "ok" };
        }
        if (taken >= 0) {
          // Clicking a plugged plug pulls it out and keeps it in hand (the cord's other end stays
          // where it is). A plug already in hand goes back to the jack it came from.
          const s = putDown(state);
          const occupant = occupied(s);
          const cords = s.cords.map((c, i) => (i === occupant ? { ...c, [key]: null } : c));
          return { state: { ...s, cords, held: occupant, from: { row: key, index: action.index } }, result: "ok" };
        }
        if (state.held === null) return { state, result: "ok" };
        const held = state.held;
        const cord = state.cords[held];
        if (!cord || cord[key] !== null) return { state, result: "ok" }; // this end is already plugged
        const next = { ...cord, [key]: action.index };
        const cords = state.cords.map((c, i) => (i === held ? next : c));
        // The plug in hand goes into the jack and the hand is empty again: the other plug waits on
        // the hook until the player takes it.
        return { state: { ...state, cords, held: null, from: null }, result: "ok" };
      }
      case "establish":
      {
        const s = putDown(state);
        if (isCorrect(s, ctx)) return { state: { ...s, solved: true }, result: "solved" };
        return { state: s, result: "strike" };
      }
    }
  },

  solution(state, ctx) {
    const actions: PatchAction[] = [];
    // Empty hands, then put every plugged cord back on its hook.
    if (state.held !== null) actions.push({ type: "take", cord: state.held });
    state.cords.forEach((c, i) => {
      if (i === state.held) return; // already unplugged by the take above
      if (c.o !== null || c.d !== null) actions.push({ type: "take", cord: i }, { type: "take", cord: i });
    });
    expectedLinks(state, ctx).forEach((link, i) => {
      if (!link) return;
      actions.push(
        { type: "take", cord: i },
        { type: "jack", row: "o", index: state.origins.indexOf(link.origin) },
        { type: "take", cord: i },
        { type: "jack", row: "d", index: state.dests.indexOf(link.dest) },
      );
    });
    actions.push({ type: "establish" });
    return actions;
  },
};
