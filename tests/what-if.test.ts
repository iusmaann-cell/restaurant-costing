import { describe, expect, it } from "vitest";
import { changeFor, simulate } from "../src/lib/what-if";

const settings = { gstPercent: 0, includesGst: false, roundingStep: 10, roundingMode: "up" };
const input = {
  settings,
  ingredients: [
    { id: "chicken", name: "Chicken", recipeUnit: "g", effectiveCostPerRecipeUnit: 1, category: "Meat" },
    { id: "oil", name: "Oil", recipeUnit: "ml", effectiveCostPerRecipeUnit: 0.5, category: "Oil" },
  ],
  preps: [],
  menus: [],
  items: [{ id: "m1", name: "Karahi", category: null, price: 1000, target: 30, lines: [{ ingredientId: "chicken", quantity: 200, unit: "g" }, { ingredientId: "oil", quantity: 200, unit: "ml" }] }],
};

describe("what-if", () => {
  it("stacks changes by scope", () => {
    const ch = [{ scope: "all" as const, target: "", pct: 5 }, { scope: "category" as const, target: "Meat", pct: 10 }];
    expect(changeFor({ id: "chicken", category: "Meat" }, ch)).toBe(15);
    expect(changeFor({ id: "oil", category: "Oil" }, ch)).toBe(5);
  });
  it("recosts items and food cost %", () => {
    const r = simulate(input, [{ scope: "ingredient", target: "chicken", pct: 50 }]);
    expect(r.rows[0].costBefore).toBe(300);
    expect(r.rows[0].costAfter).toBe(400);
    expect(r.rows[0].fcAfter).toBeCloseTo(40);
    expect(r.rows[0].suggested).toBe(1340); // 400 / 30% = 1333.3, rounded up to 10
    expect(r.avgBefore).toBeCloseTo(30);
  });
});
