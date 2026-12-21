import { db } from "./db";
import { costFor, currentPrices, ingredientInput } from "./prices";
import { ingredientConversion } from "./costing";
import { RecipeCoster, type ComponentCost, type CostPrep } from "./recipe-cost";

export type ComponentOption = ComponentCost & {
  kind: "ingredient" | "prep";
  id: string;
  category: string | null;
  defaultUnit: string;
  active: boolean;
};

/** Everything needed to cost recipes at one restaurant (or with no prices if restaurantId is null). */
export async function loadCosting(restaurantId: string | null) {
  const [ingredients, preps, prices] = await Promise.all([
    db.ingredient.findMany({ orderBy: { name: "asc" } }),
    db.prepItem.findMany({ orderBy: { name: "asc" }, include: { lines: { orderBy: { sortOrder: "asc" } } } }),
    restaurantId ? currentPrices(restaurantId) : Promise.resolve(new Map()),
  ]);
  const costPreps: CostPrep[] = preps.map((p) => ({
    id: p.id,
    name: p.name,
    yieldQty: Number(p.yieldQty),
    yieldUnit: p.yieldUnit,
    conv: prepConversion(p),
    lines: p.lines.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, quantity: Number(l.quantity), unit: l.unit })),
  }));
  const coster = new RecipeCoster(
    ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      recipeUnit: i.recipeUnit,
      effectiveCostPerRecipeUnit: costFor(prices.get(i.id)?.price, i)?.effectiveCostPerRecipeUnit ?? null,
      conv: ingredientConversion(ingredientInput(i)),
    })),
    costPreps,
  );
  const options: ComponentOption[] = [
    ...ingredients.map((i) => ({
      ...coster.ingredientCost(i.id),
      kind: "ingredient" as const,
      id: i.id,
      category: i.category,
      defaultUnit: i.recipeUnit,
      active: i.active,
    })),
    ...preps.map((p) => ({
      ...coster.prepCost(p.id),
      kind: "prep" as const,
      id: p.id,
      category: p.category,
      defaultUnit: p.yieldUnit,
      active: p.active,
    })),
  ];
  return { coster, ingredients, preps, costPreps, options };
}

export function prepConversion(p: { density: unknown; pieceQty: unknown; pieceUnit: string | null }) {
  return { density: Number(p.density ?? 1), pieceQty: p.pieceQty == null ? null : Number(p.pieceQty), pieceUnit: p.pieceUnit };
}
