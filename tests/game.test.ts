import { describe, expect, it } from "vitest";
import { generateBomb } from "../src/core/bomb";
import { createGame, formatTime, solveModule, strike, tick, timerSpeed } from "../src/core/game";
import { parseCode } from "../src/core/seed";

const bomb = generateBomb(parseCode("K7RX-10")!); // Recrue: 3 modules, 5:00, 3 strikes

describe("game state", () => {
  it("starts with the difficulty settings", () => {
    const g = createGame(bomb);
    expect(g.timeLeftMs).toBe(300_000);
    expect(g.maxStrikes).toBe(3);
    expect(g.status).toBe("running");
  });

  it("timer speeds up after strikes", () => {
    expect(timerSpeed(0)).toBe(1);
    expect(timerSpeed(1)).toBe(1.25);
    expect(timerSpeed(2)).toBe(1.5);
    let g = createGame(bomb);
    g = tick(g, 1000);
    expect(g.timeLeftMs).toBe(299_000);
    g = strike(g);
    g = tick(g, 1000);
    expect(g.timeLeftMs).toBe(297_750);
    g = strike(g);
    g = tick(g, 1000);
    expect(g.timeLeftMs).toBe(296_250);
  });

  it("explodes when time runs out", () => {
    const g = tick(createGame(bomb), 300_001);
    expect(g.status).toBe("exploded");
    expect(g.cause).toBe("time");
    expect(g.timeLeftMs).toBe(0);
  });

  it("the max-th strike is fatal and records the module", () => {
    let g = createGame(bomb);
    g = strike(g, 2);
    g = strike(g, 1);
    expect(g.status).toBe("running");
    g = strike(g, 3);
    expect(g.status).toBe("exploded");
    expect(g.cause).toBe("strikes");
    expect(g.fatalModule).toBe(3);
  });

  it("defused when every module is solved, solving twice counts once", () => {
    let g = createGame(bomb);
    g = solveModule(g, 0);
    g = solveModule(g, 0);
    g = solveModule(g, 1);
    expect(g.status).toBe("running");
    g = solveModule(g, 2);
    expect(g.status).toBe("defused");
  });

  it("nothing changes once the game is over", () => {
    const over = tick(createGame(bomb), 400_000);
    expect(strike(over)).toBe(over);
    expect(tick(over, 10)).toBe(over);
    expect(solveModule(over, 0)).toBe(over);
  });

  it("formats the timer", () => {
    expect(formatTime(300_000)).toBe("05:00");
    expect(formatTime(59_001)).toBe("01:00");
    expect(formatTime(59_000)).toBe("00:59");
    expect(formatTime(1)).toBe("00:01");
    expect(formatTime(0)).toBe("00:00");
  });
});
