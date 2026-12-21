import { describe, expect, it } from "vitest";
import { findCycle, lineCost, RecipeCoster } from "@/lib/recipe-cost";

const ingredients = [
  { id: "chicken", name: "Chicken", recipeUnit: "g", effectiveCostPerRecipeUnit: 1 }, // Rs 1 per usable g
  { id: "oil", name: "Oil", recipeUnit: "ml", effectiveCostPerRecipeUnit: 0.5 },
  { id: "tomato", name: "Tomato", recipeUnit: "g", effectiveCostPerRecipeUnit: 0.2 },
  { id: "bun", name: "Bun", recipeUnit: "pcs", effectiveCostPerRecipeUnit: 30 },
  { id: "saffron", name: "Saffron", recipeUnit: "g", effectiveCostPerRecipeUnit: null },
];
const preps = [
  // 2 kg gravy batch: 2000 g tomato (400) + 200 ml oil (100) = 500 -> 0.25 / g
  { id: "gravy", name: "Gravy", yieldQty: 2, yieldUnit: "kg", lines: [{ ingredientId: "tomato", quantity: 2, unit: "kg" }, { prepId: null, ingredientId: "oil", quantity: 200, unit: "ml" }] },
  // 1 kg masala = 500 g gravy (125) + 0.5 l oil (250) = 375 -> 0.375 / g
  { id: "masala", name: "Masala", yieldQty: 1000, yieldUnit: "g", lines: [{ prepId: "gravy", quantity: 500, unit: "g" }, { ingredientId: "oil", quantity: 0.5, unit: "l" }] },
  { id: "loopA", name: "Loop A", yieldQty: 1, yieldUnit: "kg", lines: [{ prepId: "loopB", quantity: 1, unit: "kg" }] },
  { id: "loopB", name: "Loop B", yieldQty: 1, yieldUnit: "kg", lines: [{ prepId: "loopA", quantity: 1, unit: "kg" }] },
  { id: "fancy", name: "Fancy sauce", yieldQty: 1, yieldUnit: "kg", lines: [{ ingredientId: "saffron", quantity: 1, unit: "g" }, { ingredientId: "oil", quantity: 100, unit: "ml" }] },
];

describe("RecipeCoster", () => {
  const c = new RecipeCoster(ingredients, preps);

  it("costs nested prep items", () => {
    expect(c.prepCost("gravy").costPerUnit).toBeCloseTo(250); // per kg
    expect(c.prepCost("masala").costPerUnit).toBeCloseTo(0.375); // per g
  });

  it("costs a menu item with unit conversion", () => {
    const r = c.costLines([
      { ingredientId: "chicken", quantity: 0.25, unit: "kg" }, // 250
      { prepId: "masala", quantity: 100, unit: "g" }, // 37.5
      { ingredientId: "bun", quantity: 1, unit: "pcs" }, // 30
      { ingredientId: "bun", quantity: 0.5, unit: "dozen" }, // 180
    ]);
    expect(r.total).toBeCloseTo(497.5);
    expect(r.complete).toBe(true);
  });

  it("flags missing prices through nested preps", () => {
    const r = c.costLines([{ prepId: "fancy", quantity: 100, unit: "g" }]);
    expect(r.missing).toEqual(["Saffron"]);
    expect(r.complete).toBe(false);
    // Partial cost is still shown (only the priced oil), flagged as incomplete.
    expect(r.lines[0].cost).toBeCloseTo(5);
  });

  it("rejects pieces without a piece size", () => {
    const r = c.costLines([{ ingredientId: "oil", quantity: 2, unit: "pcs" }]);
    expect(r.errors[0]).toMatch(/piece/);
    expect(r.total).toBe(0);
  });

  it("converts with density and piece size", () => {
    const c2 = new RecipeCoster(
      [
        { id: "oil", name: "Oil", recipeUnit: "ml", effectiveCostPerRecipeUnit: 0.5, conv: { density: 0.92 } },
        { id: "leg", name: "Chicken leg", recipeUnit: "g", effectiveCostPerRecipeUnit: 1, conv: { pieceQty: 150, pieceUnit: "g" } },
      ],
      [],
    );
    // 92 g of oil = 100 ml -> 50
    expect(c2.costLines([{ ingredientId: "oil", quantity: 92, unit: "g" }]).total).toBeCloseTo(50);
    // 2 legs = 300 g -> 300
    expect(c2.costLines([{ ingredientId: "leg", quantity: 2, unit: "pcs" }]).total).toBeCloseTo(300);
  });

  it("does not loop forever on circular preps", () => {
    const r = c.costLines([{ prepId: "loopA", quantity: 1, unit: "kg" }]);
    expect(r.errors.join()).toMatch(/circular/);
  });

  it("lineCost works from a component cost", () => {
    const comp = c.prepCost("gravy");
    expect(lineCost(comp, 1, "kg").cost).toBeCloseTo(250);
    // weight <-> volume uses density (default 1 g/ml)
    expect(lineCost(comp, 1, "l").cost).toBeCloseTo(250);
    expect(lineCost(comp, 1, "pcs").error).toMatch(/piece/);
  });
});

describe("findCycle", () => {
  const map = new Map(preps.map((p) => [p.id, { name: p.name, lines: p.lines as { prepId?: string | null }[] }]));
  it("detects indirect cycles", () => {
    expect(findCycle("gravy", [{ prepId: "masala" }], map)).toEqual(["Gravy", "Masala", "Gravy"]);
  });
  it("allows valid nesting", () => {
    expect(findCycle("masala", [{ prepId: "gravy" }], map)).toBeNull();
  });
});
