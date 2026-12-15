import { describe, expect, it } from "vitest";
import { generateBomb } from "../src/core/bomb";
import { createGame, solveModule, strike } from "../src/core/game";
import { parseCode } from "../src/core/seed";
import { expertTimeLeft, idleSnapshot, isNewer, parseMessage, peerIdFor, snapshotOf } from "../src/net/protocol";

const bomb = generateBomb(parseCode("K7RX-10")!);

describe("sync protocol", () => {
  it("derives the same peer id however the code is typed", () => {
    expect(peerIdFor("k7rx-10")).toBe(peerIdFor("K7RX 10"));
    expect(peerIdFor("K7RX-10")).not.toBe(peerIdFor("K7RX-20"));
  });

  it("snapshots strikes, speed, solved modules and status", () => {
    let g = createGame(bomb);
    expect(snapshotOf("K7RX-10", g, 1, false).status).toBe("waiting");
    g = solveModule(strike(g, 0), 1);
    const s = snapshotOf("K7RX-10", g, 2, true);
    expect(s).toMatchObject({ status: "running", strikes: 1, speed: 1.25, solved: 1, total: 3, maxStrikes: 3 });
  });

  it("runs the Expert timer forward between snapshots, at the announced speed", () => {
    const s = { ...snapshotOf("K7RX-10", createGame(bomb), 1, true), timeLeftMs: 60_000, speed: 1.5 };
    expect(expertTimeLeft(s, 1000, 200)).toBe(60_000 - 1100 * 1.5);
    expect(expertTimeLeft({ ...s, status: "exploded" }, 5000, 0)).toBe(60_000);
    expect(expertTimeLeft(s, 1e9, 0)).toBe(0);
  });

  it("rejects malformed or foreign messages", () => {
    const good = idleSnapshot("K7RX-10", 3, { timeSeconds: 300, maxStrikes: 3, modules: 3 }, "waiting");
    expect(parseMessage(good)).toEqual(good);
    expect(parseMessage({ ...good, v: 99 })).toBeNull();
    expect(parseMessage({ ...good, status: "boom" })).toBeNull();
    expect(parseMessage({ ...good, strikes: "1" })).toBeNull();
    expect(parseMessage("hello")).toBeNull();
    expect(parseMessage({ t: "ping", at: 12 })).toEqual({ t: "ping", at: 12 });
  });

  it("ignores snapshots older than the one shown", () => {
    const a = idleSnapshot("K7RX-10", 5, { timeSeconds: 300, maxStrikes: 3, modules: 3 }, "waiting");
    expect(isNewer(a, { ...a, seq: 4 })).toBe(false);
    expect(isNewer(a, { ...a, seq: 6 })).toBe(true);
    expect(isNewer(a, { ...a, code: "AAAA-10", seq: 1 })).toBe(true);
  });
});
