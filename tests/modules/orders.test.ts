import { describe, expect, it } from "vitest";
import { CONFUSABLE, ordersLogic, verdictOf, violations, type OrdersRules, type OrdersState } from "../../src/modules/orders/logic";
import { cases, expectSolvable, run } from "./common";

const all = cases<OrdersRules, OrdersState>(ordersLogic);

describe("Ordres de mission", () => {
  it("every sheet is authentic or breaks exactly one condition; each order keeps its status across copies", () => {
    for (const c of all) {
      for (const copies of c.state.sheets) {
        const status = copies.map((o) => violations(o, c.ctx.info, c.ctx.rules).length);
        for (const n of status) expect(n).toBeLessThanOrEqual(1);
        expect(new Set(status.map((n) => n === 0)).size).toBe(1);
      }
    }
  });

  it("1 or 2 false orders per bomb", () => {
    for (const c of all) {
      const fakes = c.state.sheets.filter((copies) => verdictOf(copies[0]!, c.ctx.info, c.ctx.rules) === "reject").length;
      expect(fakes).toBeGreaterThanOrEqual(1);
      expect(fakes).toBeLessThanOrEqual(2);
    }
  });

  it("a forged matricule differs from the real one by one look-alike character", () => {
    let seen = 0;
    for (const c of all) {
      for (const o of c.state.sheets.flat()) {
        if (o.matricule === c.ctx.info.matricule) continue;
        seen++;
        const diffs = [...o.matricule].flatMap((ch, i) => (ch !== c.ctx.info.matricule[i] ? [i] : []));
        expect(diffs).toHaveLength(1);
        expect(CONFUSABLE[c.ctx.info.matricule[diffs[0]!]!]).toBe(o.matricule[diffs[0]!]);
      }
    }
    expect(seen).toBeGreaterThan(50);
  });

  it("every kind of fault comes up", () => {
    const kinds = new Set(all.flatMap((c) => c.state.sheets.flat().flatMap((o) => violations(o, c.ctx.info, c.ctx.rules))));
    expect([...kinds].sort()).toEqual(["arsenal", "commandant", "grade", "matricule", "star", "unit", "unknown"]);
  });

  it("the solution solves without strike on 1000 seeds", () => {
    for (const c of all) {
      const r = expectSolvable(ordersLogic, c);
      expect(r).not.toContain("strike");
      expect(r.at(-1)).toBe("solved");
    }
  });

  it("a wrong stamp strikes and brings a new sheet of the same status", () => {
    const c = all[7]!;
    const first = c.state.sheets[0]![0]!;
    const wrong = verdictOf(first, c.ctx.info, c.ctx.rules) === "approve" ? "reject" : "approve";
    const r = run(ordersLogic, c.state, [{ type: "stamp", verdict: wrong }], c.ctx);
    expect(r.results).toEqual(["strike"]);
    expect(r.state.current).toBe(0);
    expect(r.state.copy).toBe(1);
    expect(verdictOf(r.state.sheets[0]![1]!, c.ctx.info, c.ctx.rules)).toBe(verdictOf(first, c.ctx.info, c.ctx.rules));
    expect(expectSolvable(ordersLogic, { ...c, state: r.state })).not.toContain("strike");
  });
});
