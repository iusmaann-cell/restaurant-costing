import { describe, expect, it } from "vitest";
import { classify } from "../src/lib/menu-engineering";

describe("menu engineering", () => {
  it("classifies by popularity (70% of fair share) and weighted average margin", () => {
    const r = classify([
      { id: "a", name: "A", category: null, qty: 100, net: 1000, cost: 300 }, // cm 700, popular
      { id: "b", name: "B", category: null, qty: 100, net: 500, cost: 300 }, // cm 200, popular
      { id: "c", name: "C", category: null, qty: 10, net: 1500, cost: 400 }, // cm 1100, rare
      { id: "d", name: "D", category: null, qty: 10, net: 400, cost: 300 }, // cm 100, rare
    ]);
    // fair share 55, threshold 38.5; avg cm = (70000+20000+11000+1000)/220 = 463.6
    expect(r.popThreshold).toBeCloseTo(38.5);
    expect(r.avgCm).toBeCloseTo(463.64, 1);
    expect(r.rows.map((x) => x.cls)).toEqual(["Star", "Plowhorse", "Puzzle", "Dog"]);
  });
});
