import { db } from "./db";
import { costFor, currentPrices, ingredientInput } from "./prices";
import { ingredientConversion } from "./costing";
import { RecipeCoster, type ComponentCost, type CostIngredient, type CostLine, type CostMenu, type CostPrep } from "./recipe-cost";

type DbLine = { ingredientId: string | null; componentPrepId: string | null; componentMenuItemId?: string | null; quantity: unknown; unit: string };

/** Database recipe lines -> costing engine lines. */
export function toCostLines(lines: DbLine[]): CostLine[] {
  return lines.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, menuId: l.componentMenuItemId ?? null, quantity: Number(l.quantity), unit: l.unit }));
}

/** Option key used by the recipe builder: i:, p: or m: plus the id. */
export function lineKey(l: { ingredientId: string | null; componentPrepId: string | null; componentMenuItemId?: string | null }) {
  return l.ingredientId ? `i:${l.ingredientId}` : l.componentPrepId ? `p:${l.componentPrepId}` : `m:${l.componentMenuItemId}`;
}

export type ComponentOption = ComponentCost & {
  kind: "ingredient" | "prep" | "menu";
  id: string;
  category: string | null;
  defaultUnit: string;
  active: boolean;
};

/** Everything needed to cost recipes at one restaurant (or with no prices if restaurantId is null). */
export async function loadCosting(restaurantId: string | null) {
  const [ingredients, preps, menus, prices] = await Promise.all([
    db.ingredient.findMany({ orderBy: { name: "asc" } }),
    db.prepItem.findMany({ orderBy: { name: "asc" }, include: { lines: { orderBy: { sortOrder: "asc" } } } }),
    db.menuItem.findMany({ orderBy: { name: "asc" }, include: { lines: { orderBy: { sortOrder: "asc" } } } }),
    restaurantId ? currentPrices(restaurantId) : Promise.resolve(new Map()),
  ]);
  const costPreps: CostPrep[] = preps.map((p) => ({
    id: p.id,
    name: p.name,
    yieldQty: Number(p.yieldQty),
    yieldUnit: p.yieldUnit,
    conv: prepConversion(p),
    lines: toCostLines(p.lines),
  }));
  const costIngredients: CostIngredient[] = ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    recipeUnit: i.recipeUnit,
    effectiveCostPerRecipeUnit: costFor(prices.get(i.id)?.price, i)?.effectiveCostPerRecipeUnit ?? null,
    conv: ingredientConversion(ingredientInput(i)),
  }));
  const costMenus: CostMenu[] = menus.map((m) => ({ id: m.id, name: m.name, lines: toCostLines(m.lines) }));
  const coster = new RecipeCoster(costIngredients, costPreps, costMenus);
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
    ...menus.map((m) => ({
      ...coster.menuCost(m.id),
      kind: "menu" as const,
      id: m.id,
      category: m.category,
      defaultUnit: "pcs",
      active: m.active,
    })),
  ];
  return { coster, ingredients, preps, menus, costPreps, costIngredients, costMenus, options };
}

export function prepConversion(p: { density: unknown; pieceQty: unknown; pieceUnit: string | null }) {
  return { density: Number(p.density ?? 1), pieceQty: p.pieceQty == null ? null : Number(p.pieceQty), pieceUnit: p.pieceUnit };
}
