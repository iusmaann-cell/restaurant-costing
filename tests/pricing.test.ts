import { describe, expect, it } from "vitest";
import { foodCostPct, menuPrice, netPrice, roundPrice, suggestPrice, targetFor } from "@/lib/pricing";

describe("pricing", () => {
  const s = { gstPercent: 16, includesGst: true, roundingStep: 10, roundingMode: "up" };
  it("handles GST inclusive and exclusive prices", () => {
    expect(netPrice(1160, s)).toBeCloseTo(1000);
    expect(menuPrice(1000, s)).toBeCloseTo(1160);
    expect(netPrice(1000, { ...s, includesGst: false })).toBe(1000);
  });
  it("rounds prices", () => {
    expect(roundPrice(487.2, 10, "up")).toBe(490);
    expect(roundPrice(480, 10, "up")).toBe(480);
    expect(roundPrice(487.2, 10, "nearest")).toBe(490);
    expect(roundPrice(484, 10, "nearest")).toBe(480);
    expect(roundPrice(487.2, 100, "ending9")).toBe(499);
    expect(roundPrice(499, 100, "ending9")).toBe(499);
    expect(roundPrice(500.5, 100, "ending9")).toBe(599);
    expect(roundPrice(481, 10, "ending9")).toBe(489);
    expect(roundPrice(487.234, 10, "none")).toBe(487.23);
  });
  it("suggests a price from cost and target", () => {
    // cost 300 at 30% -> net 1000 -> 1160 incl. GST
    const p = suggestPrice(300, 30, s)!;
    expect(p.net).toBeCloseTo(1000);
    expect(p.raw).toBeCloseTo(1160);
    expect(p.rounded).toBe(1160);
    expect(suggestPrice(0, 30, s)).toBeNull();
  });
  it("computes food cost % on the net price", () => {
    expect(foodCostPct(300, 1000)).toBeCloseTo(30);
    expect(foodCostPct(300, 0)).toBeNull();
  });
  it("picks the most specific target", () => {
    const cats = new Map([["Karahi", 35]]);
    expect(targetFor({ targetFoodCostPct: 25, category: "Karahi" }, cats, 30)).toBe(25);
    expect(targetFor({ category: "Karahi" }, cats, 30)).toBe(35);
    expect(targetFor({ category: "Drinks" }, cats, 30)).toBe(30);
  });
});
