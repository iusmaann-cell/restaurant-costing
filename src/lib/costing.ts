import { convertWith, isUnit, UNITS, type Conversion } from "./units";

export type IngredientCostInput = {
  packCount?: number; // items inside one purchase unit, e.g. 10 pieces in a carton (default 1)
  packSize: number; // size of each item, in packUnit, e.g. 1.5
  packUnit: string; // e.g. kg
  recipeUnit: string;
  yieldPct: number; // 0-100
  density?: number | null; // g per ml
  pieceQty?: number | null; // what one "pcs" equals
  pieceUnit?: string | null;
};

export type IngredientCost = {
  recipeUnitsPerPack: number;
  /** Cost of one recipe unit as purchased (before trimming/cooking loss). */
  costPerRecipeUnit: number;
  /** Cost of one usable recipe unit after yield loss. */
  effectiveCostPerRecipeUnit: number;
};

/**
 * The conversions an ingredient effectively has. When a pack holds several
 * items of a weight/volume (10 x 1.5 kg), one piece is one of those items,
 * unless a piece size is set explicitly.
 */
export function ingredientConversion(i: IngredientCostInput): Conversion {
  let pieceQty = i.pieceQty ?? null;
  let pieceUnit = i.pieceUnit ?? null;
  if (!(pieceQty && pieceUnit) && (i.packCount ?? 1) > 1 && isUnit(i.packUnit) && UNITS[i.packUnit].dimension !== "count") {
    pieceQty = i.packSize;
    pieceUnit = i.packUnit;
  }
  return { density: i.density ?? 1, pieceQty, pieceUnit };
}

/** Total quantity in one purchase unit, expressed in the recipe unit (null if not convertible). */
export function recipeUnitsPerPack(i: IngredientCostInput): number | null {
  return convertWith((i.packCount ?? 1) * i.packSize, i.packUnit, i.recipeUnit, ingredientConversion(i));
}

/**
 * Price is for ONE purchase unit (e.g. one carton). Returns the cost per
 * recipe unit (e.g. per ml), raw and after yield.
 */
export function ingredientCost(price: number, i: IngredientCostInput): IngredientCost {
  const perPack = recipeUnitsPerPack(i);
  if (perPack == null) throw new Error(`Cannot convert ${i.packUnit} to ${i.recipeUnit}`);
  if (!(perPack > 0)) throw new Error("Pack size must be greater than zero");
  const yieldFraction = Math.min(Math.max(i.yieldPct, 0.01), 100) / 100;
  const costPerRecipeUnit = price / perPack;
  return { recipeUnitsPerPack: perPack, costPerRecipeUnit, effectiveCostPerRecipeUnit: costPerRecipeUnit / yieldFraction };
}

/** Percentage change from previous to current, or null when not comparable. */
export function pctChange(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}
