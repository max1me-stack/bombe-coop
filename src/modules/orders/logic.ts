import type { ModuleCtx, ModuleLogic } from "../../core/module";
import type { Rng } from "../../core/rng";
import type { BombInfo } from "../../core/types";
import { FACTORIES, hasBrokenSeal } from "../../core/info";

/**
 * Ordres de mission ★★ — 3 typed orders come out one after another. The Expert checks each one
 * against 6 conditions; the Defuser stamps it APPROUVÉ or REJETÉ. Every false order breaks exactly
 * one condition. A wrong stamp destroys the sheet and a new one of the same status comes out.
 */

export const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"] as const;
export const GRADES = ["Lieutenant", "Capitaine", "Commandant", "Colonel"] as const;
export type Grade = (typeof GRADES)[number];
export const COMMANDANT: Grade = "Commandant";

/** Army units, then the arsenals named after the factories of the build plate. */
export const ARMY_UNITS = [
  "1er Bataillon du Génie",
  "4e Groupe de Génie",
  "7e Cie de Transmissions",
  "12e Rgt d'Artillerie",
  "2e Escadron de Reconnaissance",
  "9e Section Technique",
  "3e Groupe de Déminage",
  "11e Bataillon de Chasseurs",
  "5e Parc d'Armement",
  "8e Cie de Sapeurs",
  "6e Groupe Logistique",
  "10e Section Chimique",
] as const;
export const arsenalOf = (factory: string) => `Arsenal ${factory}`;
export const UNITS: readonly string[] = [...ARMY_UNITS, ...FACTORIES.map(arsenalOf)];
export const UNITS_PER_MONTH = 6;

/** Surnames of officers (listed or not in the manual). */
export const SURNAMES = [
  "MARCEAU", "DELORME", "VASSEUR", "GARNIER", "LEBRETON", "FAURÉ", "ROCHAT", "MOULIN",
  "TESSIER", "BARRAL", "CHEVRIER", "DUVERNOY", "LAMBERT", "PRADEL", "QUINTIN", "SAUVAGE",
  "AUBRAC", "BELLOT", "COLLARD", "DAUMAS", "ESTÈVE", "FOURNEL", "GILLOT", "HUGUENIN",
] as const;
export const OFFICERS_LISTED = 12;

/** Look-alike characters used by forged matricules (both ways). */
export const CONFUSABLE: Record<string, string> = { "5": "S", S: "5", "8": "B", B: "8", "2": "Z", Z: "2" };

export interface Officer {
  name: string;
  grade: Grade;
}

export interface OrdersRules {
  /** Units cleared for each month (index 0 = janvier). */
  cleared: string[][];
  /** Officers cleared to sign, with their grade. */
  officers: Officer[];
}

export interface Order {
  unit: string;
  day: number;
  month: number;
  matricule: string;
  signer: Officer;
  /** Branches of the star on the round seal. */
  star: number;
}

export type Fault = "matricule" | "unit" | "unknown" | "grade" | "star" | "commandant" | "arsenal";
export type Verdict = "approve" | "reject";

export interface OrdersState {
  /** For each of the 3 orders, the sheet and its spares (same status), used after a wrong stamp. */
  sheets: Order[][];
  /** Order being examined (0-2). */
  current: number;
  /** Which copy of the current order is in the slot. */
  copy: number;
  /** Verdicts stamped so far, in order. */
  stamped: Verdict[];
  solved: boolean;
}

export type OrdersAction = { type: "stamp"; verdict: Verdict };

export const SHEETS = 3;
const COPIES = 4;

export const starTarget = (info: BombInfo) => info.cells + 3;

/** Every condition the order breaks (empty = authentic). The single source of the rule. */
export function violations(o: Order, info: BombInfo, rules: OrdersRules): Fault[] {
  const v: Fault[] = [];
  if (o.matricule !== info.matricule) v.push("matricule");
  if (!rules.cleared[o.month]!.includes(o.unit)) v.push("unit");
  const listed = rules.officers.find((p) => p.name === o.signer.name);
  if (!listed) v.push("unknown");
  else if (listed.grade !== o.signer.grade) v.push("grade");
  if (o.star !== starTarget(info)) v.push("star");
  if (hasBrokenSeal(info) && o.signer.grade === COMMANDANT) v.push("commandant");
  if (o.unit === arsenalOf(info.plate.factory)) v.push("arsenal");
  return v;
}

export const verdictOf = (o: Order, info: BombInfo, rules: OrdersRules): Verdict => (violations(o, info, rules).length === 0 ? "approve" : "reject");

/** Builds an order with exactly the given fault (or none), or null if that fault is impossible here. */
export function makeOrder(rng: Rng, info: BombInfo, rules: OrdersRules, fault: Fault | null): Order | null {
  const arsenal = arsenalOf(info.plate.factory);
  const broken = hasBrokenSeal(info);
  const grades = GRADES.filter((g) => !(broken && g === COMMANDANT));
  let month = rng.int(0, 11);
  const okUnits = (m: number) => rules.cleared[m]!.filter((u) => u !== arsenal);
  let unit = rng.pick(okUnits(month));
  const signers = rules.officers.filter((p) => !(broken && p.grade === COMMANDANT));
  let signer: Officer = { ...rng.pick(signers) };
  let star = starTarget(info);
  let matricule = info.matricule;

  switch (fault) {
    case null:
      break;
    case "matricule": {
      const spots = [...matricule].flatMap((c, i) => (CONFUSABLE[c] ? [i] : []));
      if (spots.length === 0) return null;
      const i = rng.pick(spots);
      matricule = matricule.slice(0, i) + CONFUSABLE[matricule[i]!]! + matricule.slice(i + 1);
      break;
    }
    case "unit": {
      const off = UNITS.filter((u) => u !== arsenal && !rules.cleared[month]!.includes(u));
      unit = rng.pick(off);
      break;
    }
    case "unknown": {
      const listed = new Set(rules.officers.map((p) => p.name));
      signer = { name: rng.pick(SURNAMES.filter((n) => !listed.has(n))), grade: rng.pick(grades) };
      break;
    }
    case "grade": {
      const wrong = grades.filter((g) => g !== signer.grade);
      signer = { ...signer, grade: rng.pick(wrong) };
      break;
    }
    case "star": {
      const options = [-2, -1, 1, 2].map((d) => star + d).filter((n) => n >= 3);
      star = rng.pick(options);
      break;
    }
    case "commandant": {
      if (!broken) return null;
      signer = { ...rng.pick(rules.officers.filter((p) => p.grade === COMMANDANT)) };
      break;
    }
    case "arsenal": {
      const months = rules.cleared.flatMap((us, m) => (us.includes(arsenal) ? [m] : []));
      if (months.length === 0) return null;
      month = rng.pick(months);
      unit = arsenal;
      break;
    }
  }
  return { unit, day: rng.int(1, 28), month, matricule, signer, star };
}

const FAULTS: Fault[] = ["matricule", "unit", "unknown", "grade", "star", "commandant", "arsenal"];

/** An order of the given status: authentic, or false with exactly one fault. */
function makeSheet(rng: Rng, info: BombInfo, rules: OrdersRules, genuine: boolean): Order {
  if (genuine) return makeOrder(rng, info, rules, null)!;
  for (;;) {
    const o = makeOrder(rng, info, rules, rng.pick(FAULTS));
    if (o) return o;
  }
}

export const ordersLogic: ModuleLogic<OrdersRules, OrdersState, OrdersAction> = {
  id: "orders",
  name: "Ordres de mission",
  stars: 2,
  kind: "regular",

  rules(rng) {
    const cleared = MONTHS.map(() => rng.sample([...UNITS], UNITS_PER_MONTH));
    const names = rng.sample([...SURNAMES], OFFICERS_LISTED);
    // At least two commandants, so the "procédure de compromission" can come up.
    const grades: Grade[] = [COMMANDANT, COMMANDANT, ...Array.from({ length: OFFICERS_LISTED - 2 }, () => rng.pick(GRADES))];
    const officers = rng.shuffle(names.map((name, i) => ({ name, grade: grades[i]! })));
    return { cleared, officers: [...officers].sort((a, b) => a.name.localeCompare(b.name, "fr")) };
  },

  generate(rng, info, rules) {
    const fakes = rng.int(1, 2);
    const fakeAt = new Set(rng.sample([0, 1, 2], fakes));
    const sheets = Array.from({ length: SHEETS }, (_, i) => Array.from({ length: COPIES }, () => makeSheet(rng, info, rules, !fakeAt.has(i))));
    return { sheets, current: 0, copy: 0, stamped: [], solved: false };
  },

  apply(state, action, ctx: ModuleCtx<OrdersRules>) {
    if (state.solved) return { state, result: "ok" };
    const order = state.sheets[state.current]![state.copy]!;
    if (action.verdict !== verdictOf(order, ctx.info, ctx.rules)) {
      return { state: { ...state, copy: (state.copy + 1) % COPIES }, result: "strike" };
    }
    const stamped = [...state.stamped, action.verdict];
    const current = state.current + 1;
    if (current >= SHEETS) return { state: { ...state, stamped, current: SHEETS - 1, solved: true }, result: "solved" };
    return { state: { ...state, stamped, current, copy: 0 }, result: "ok" };
  },

  solution(state, ctx) {
    if (state.solved) return [];
    return state.sheets.slice(state.current).map((copies, k) => ({
      type: "stamp",
      verdict: verdictOf(copies[k === 0 ? state.copy : 0]!, ctx.info, ctx.rules),
    }));
  },
};
