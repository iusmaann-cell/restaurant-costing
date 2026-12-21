import { describe, expect, it } from "vitest";
import { convert, parseUnit, sameDimension } from "@/lib/units";
import { ingredientCost, pctChange } from "@/lib/costing";
import { toIsoDate, toNumber } from "@/lib/excel";

describe("units", () => {
  it("parses aliases", () => {
    expect(parseUnit("KG")).toBe("kg");
    expect(parseUnit("Litre")).toBe("l");
    expect(parseUnit("pieces")).toBe("pcs");
    expect(parseUnit("bucket")).toBeNull();
  });
  it("converts within a dimension", () => {
    expect(convert(25, "kg", "g")).toBe(25000);
    expect(convert(16, "l", "ml")).toBe(16000);
    expect(convert(2, "dozen", "pcs")).toBe(24);
    expect(() => convert(1, "kg", "ml")).toThrow();
    expect(sameDimension("g", "lb")).toBe(true);
  });
});

describe("ingredientCost", () => {
  it("costs a 25 kg bag per gram", () => {
    const c = ingredientCost(5000, { packSize: 25, packUnit: "kg", recipeUnit: "g", yieldPct: 100 });
    expect(c.recipeUnitsPerPack).toBe(25000);
    expect(c.costPerRecipeUnit).toBeCloseTo(0.2);
    expect(c.effectiveCostPerRecipeUnit).toBeCloseTo(0.2);
  });
  it("applies yield loss", () => {
    const c = ingredientCost(700, { packSize: 1, packUnit: "kg", recipeUnit: "g", yieldPct: 70 });
    expect(c.costPerRecipeUnit).toBeCloseTo(0.7);
    expect(c.effectiveCostPerRecipeUnit).toBeCloseTo(1);
  });
  it("computes percent change", () => {
    expect(pctChange(110, 100)).toBeCloseTo(10);
    expect(pctChange(100, null)).toBeNull();
  });
});

describe("excel parsing helpers", () => {
  it("reads numbers with commas and currency", () => {
    expect(toNumber("1,250")).toBe(1250);
    expect(toNumber("Rs. 300")).toBe(300);
    expect(toNumber("abc")).toBeNaN();
    expect(toNumber("")).toBeUndefined();
  });
  it("reads dates in several formats", () => {
    expect(toIsoDate("2026-12-21")).toBe("2026-12-21");
    expect(toIsoDate("21/12/2026")).toBe("2026-12-21");
    expect(toIsoDate("31/02/2026")).toBeNull();
    expect(toIsoDate(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01-05");
  });
});
