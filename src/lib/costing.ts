import { convert } from "./units";

export type IngredientCostInput = {
  packSize: number; // quantity in one purchase unit, in packUnit
  packUnit: string;
  recipeUnit: string;
  yieldPct: number; // 0-100
};

export type IngredientCost = {
  recipeUnitsPerPack: number;
  /** Cost of one recipe unit as purchased (before trimming/cooking loss). */
  costPerRecipeUnit: number;
  /** Cost of one usable recipe unit after yield loss. */
  effectiveCostPerRecipeUnit: number;
};

/**
 * Price is for ONE purchase unit (e.g. one 25 kg bag). Returns the cost per
 * recipe unit (e.g. per gram), raw and after yield.
 */
export function ingredientCost(price: number, i: IngredientCostInput): IngredientCost {
  const recipeUnitsPerPack = convert(i.packSize, i.packUnit, i.recipeUnit);
  if (!(recipeUnitsPerPack > 0)) throw new Error("Pack size must be greater than zero");
  const yieldFraction = Math.min(Math.max(i.yieldPct, 0.01), 100) / 100;
  const costPerRecipeUnit = price / recipeUnitsPerPack;
  return {
    recipeUnitsPerPack,
    costPerRecipeUnit,
    effectiveCostPerRecipeUnit: costPerRecipeUnit / yieldFraction,
  };
}

/** Percentage change from previous to current, or null when not comparable. */
export function pctChange(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}
