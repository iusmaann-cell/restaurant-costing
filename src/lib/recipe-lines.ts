// Shared recipe-line validation and mapping (server only).
import { z } from "zod";
import { db } from "./db";
import { canConvert, conversionHint, isUnit, UNITS } from "./units";
import { ingredientConversion } from "./costing";
import { ingredientInput } from "./prices";
import { prepConversion } from "./recipe-data";

export const lineSchema = z.object({
  ingredientId: z.string().nullish(),
  prepId: z.string().nullish(),
  menuId: z.string().nullish(),
  quantity: z.number().positive("Every quantity must be more than zero"),
  unit: z.string(),
  notes: z.string().max(200).nullish(),
});
export type LineInput = z.infer<typeof lineSchema>;

/**
 * Checks every line points at a real component and uses a unit that can be
 * converted to it. `allowMenu` lets menu items (combos) be components.
 */
export async function checkLines(lines: LineInput[], allowMenu = false): Promise<string | null> {
  const ids = (k: "ingredientId" | "prepId" | "menuId") => lines.flatMap((l) => (l[k] ? [l[k]!] : []));
  const [ings, preps, menus] = await Promise.all([
    db.ingredient.findMany({ where: { id: { in: ids("ingredientId") } } }),
    db.prepItem.findMany({ where: { id: { in: ids("prepId") } } }),
    db.menuItem.findMany({ where: { id: { in: ids("menuId") } } }),
  ]);
  const ingMap = new Map(ings.map((i) => [i.id, i]));
  const prepMap = new Map(preps.map((p) => [p.id, p]));
  const menuMap = new Map(menus.map((m) => [m.id, m]));
  for (const [n, l] of lines.entries()) {
    const count = [l.ingredientId, l.prepId, l.menuId].filter(Boolean).length;
    if (count !== 1) return `Line ${n + 1}: choose one ingredient or prep item`;
    if (!isUnit(l.unit)) return `Line ${n + 1}: unknown unit "${l.unit}"`;
    if (l.menuId) {
      if (!allowMenu) return `Line ${n + 1}: menu items can only be used inside other menu items (combos)`;
      const m = menuMap.get(l.menuId);
      if (!m) return `Line ${n + 1}: that menu item no longer exists`;
      if (UNITS[l.unit].dimension !== "count") return `Line ${n + 1}: ${m.name} is counted in pcs`;
      continue;
    }
    const comp = l.ingredientId ? ingMap.get(l.ingredientId) : prepMap.get(l.prepId!);
    if (!comp) return `Line ${n + 1}: that ingredient or prep item no longer exists`;
    const baseUnit = "recipeUnit" in comp ? comp.recipeUnit : comp.yieldUnit;
    const conv = "recipeUnit" in comp ? ingredientConversion(ingredientInput(comp)) : prepConversion(comp);
    if (!canConvert(l.unit, baseUnit, conv)) return `Line ${n + 1}: ${comp.name}: ${conversionHint(l.unit, baseUnit)}`;
  }
  return null;
}

export const lineRows = (lines: LineInput[]) =>
  lines.map((l, i) => ({
    ingredientId: l.ingredientId || null,
    componentPrepId: l.prepId || null,
    componentMenuItemId: l.menuId || null,
    quantity: l.quantity,
    unit: l.unit,
    notes: l.notes?.trim() || null,
    sortOrder: i,
  }));


/** Human name of whatever owns a recipe line. */
export function ownerName(l: {
  menuItem?: { name: string } | null; prepItem?: { name: string } | null;
  modifierOption?: { name: string; group?: { name: string } } | null; packagingMenuItem?: { name: string } | null;
}): string {
  if (l.menuItem) return l.menuItem.name;
  if (l.prepItem) return l.prepItem.name;
  if (l.modifierOption) return `${l.modifierOption.group?.name ? `${l.modifierOption.group.name}: ` : ""}${l.modifierOption.name}`;
  if (l.packagingMenuItem) return `${l.packagingMenuItem.name} (packaging)`;
  return "another recipe";
}
