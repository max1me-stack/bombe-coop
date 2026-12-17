import { describe, expect, it } from "vitest";
import { lampFlickers } from "../src/three/Bunker";

describe("bunker lamp", () => {
  it("flickers 2 or 3 times per game, well inside the time limit and far apart", () => {
    for (let i = 0; i < 200; i++) {
      const f = lampFlickers(`G${i}`, 300);
      expect(f.length).toBeGreaterThanOrEqual(2);
      expect(f.length).toBeLessThanOrEqual(3);
      f.forEach((x, k) => {
        expect(x.at).toBeGreaterThanOrEqual(35);
        expect(x.at + x.len).toBeLessThan(300);
        expect(x.len).toBeLessThan(2.5);
        if (k > 0) expect(x.at - f[k - 1]!.at).toBeGreaterThanOrEqual(30);
      });
    }
  });
});
