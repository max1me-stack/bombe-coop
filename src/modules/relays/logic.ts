import type { ModuleLogic } from "../../core/module";

/**
 * Banc de relais ★★★ — nine relays behind a panel, wired in secret (the wiring is in the manual).
 * Pressing a relay's button flips it and every relay it is wired to. Close them all (I) without ever
 * pressing a relay that already shows I.
 */

export const RELAYS = 9;
const ALL_CLOSED = (1 << RELAYS) - 1;

export interface RelaysRules {
  /** links[i]: relays (0..8) flipped along with relay i, 1 to 3 of them. Directed. */
  links: number[][];
}

export interface RelaysState {
  /** Bit i set = relay i closed (flag I). */
  closed: number;
  solved: boolean;
}

export type RelaysAction = { type: "press"; relay: number };

export const isClosed = (closed: number, i: number) => (closed & (1 << i)) !== 0;
export const pressMask = (rules: RelaysRules, i: number) => rules.links[i]!.reduce((m, j) => m | (1 << j), 1 << i);

/** Rank over GF(2) of the nine press masks. */
function rank(masks: number[]): number {
  const rows = [...masks];
  let r = 0;
  for (let bit = 0; bit < RELAYS; bit++) {
    const p = rows.findIndex((m, k) => k >= r && (m & (1 << bit)) !== 0);
    if (p < 0) continue;
    [rows[r], rows[p]] = [rows[p]!, rows[r]!];
    for (let k = 0; k < rows.length; k++) if (k !== r && rows[k]! & (1 << bit)) rows[k]! ^= rows[r]!;
    r++;
  }
  return r;
}

/** The only set of relays whose presses close everything (as a bitmask), by trying all 512 sets. */
export function pressSet(closed: number, rules: RelaysRules): number {
  for (let set = 0; set < 1 << RELAYS; set++) {
    let s = closed;
    for (let i = 0; i < RELAYS; i++) if (set & (1 << i)) s ^= pressMask(rules, i);
    if (s === ALL_CLOSED) return set;
  }
  return -1;
}

/** An order for the presses of `set` that never presses a closed relay, or null. */
export function safeOrder(closed: number, set: number, rules: RelaysRules): number[] | null {
  const todo = Array.from({ length: RELAYS }, (_, i) => i).filter((i) => set & (1 << i));
  const go = (s: number, left: number[]): number[] | null => {
    if (!left.length) return [];
    for (const i of left) {
      if (isClosed(s, i)) continue;
      const rest = go(
        s ^ pressMask(rules, i),
        left.filter((x) => x !== i),
      );
      if (rest) return [i, ...rest];
    }
    return null;
  };
  return go(closed, todo);
}

export const popcount = (x: number) => [...x.toString(2)].filter((c) => c === "1").length;

export const relaysLogic: ModuleLogic<RelaysRules, RelaysState, RelaysAction> = {
  id: "relays",
  name: "Banc de relais",
  stars: 3,
  kind: "regular",

  rules(rng) {
    // The wiring must be invertible: from any state, exactly one set of presses closes everything.
    for (;;) {
      const links = Array.from({ length: RELAYS }, (_, i) =>
        rng.sample(
          Array.from({ length: RELAYS }, (_, j) => j).filter((j) => j !== i),
          rng.int(1, 3),
        ),
      );
      if (rank(links.map((_, i) => pressMask({ links }, i))) === RELAYS) return { links };
    }
  },

  generate(rng, _info, rules) {
    for (let attempt = 0; attempt < 10000; attempt++) {
      const size = rng.int(3, 6);
      const set = rng.sample(
        Array.from({ length: RELAYS }, (_, i) => i),
        size,
      ).reduce((m, i) => m | (1 << i), 0);
      let closed = ALL_CLOSED;
      for (let i = 0; i < RELAYS; i++) if (set & (1 << i)) closed ^= pressMask(rules, i);
      if (closed === ALL_CLOSED) continue;
      if (safeOrder(closed, set, rules)) return { closed, solved: false };
    }
    throw new Error("relays: could not generate a solvable start");
  },

  apply(state, action, ctx) {
    if (state.solved) return { state, result: "ok" };
    const wasClosed = isClosed(state.closed, action.relay);
    // The flip happens anyway: a short circuit also costs position.
    const closed = state.closed ^ pressMask(ctx.rules, action.relay);
    if (wasClosed) return { state: { ...state, closed }, result: "strike" };
    if (closed === ALL_CLOSED) return { state: { closed, solved: true }, result: "solved" };
    return { state: { ...state, closed }, result: "ok" };
  },

  solution(state, ctx) {
    const order = safeOrder(state.closed, pressSet(state.closed, ctx.rules), ctx.rules) ?? [];
    return order.map((relay) => ({ type: "press" as const, relay }));
  },
};

