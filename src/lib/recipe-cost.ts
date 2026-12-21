// Pure recipe-costing engine. No database access: callers pass in the
// ingredients (with their current effective cost at one restaurant) and the
// prep items (with their recipe lines). Works the same on server and client.

import { conversionHint, convertWith, isUnit, UNIT_CODES, type Conversion } from "./units";

export type CostIngredient = {
  id: string;
  name: string;
  recipeUnit: string;
  /** Cost of one USABLE recipe unit after yield, or null if no price. */
  effectiveCostPerRecipeUnit: number | null;
  conv?: Conversion;
};

export type CostLine = {
  ingredientId?: string | null;
  prepId?: string | null;
  /** A whole menu item used as a component (combos), always counted in pcs. */
  menuId?: string | null;
  quantity: number;
  unit: string;
};

export type CostPrep = {
  id: string;
  name: string;
  yieldQty: number;
  yieldUnit: string;
  conv?: Conversion;
  lines: CostLine[];
};

export type CostMenu = { id: string; name: string; lines: CostLine[] };

export type LineResult = {
  kind: "ingredient" | "prep" | "menu";
  componentId: string;
  name: string;
  quantity: number;
  unit: string;
  cost: number | null;
  error?: string;
};

export type RecipeResult = {
  total: number;
  /** Ingredient names without a price, anywhere in the tree. */
  missing: string[];
  /** Structural problems (bad units, cycles, deleted components). */
  errors: string[];
  lines: LineResult[];
  complete: boolean;
};

export type ComponentCost = {
  key: string; // "i:<id>", "p:<id>" or "m:<id>"
  name: string;
  /** The unit costs are expressed in (recipe unit / yield unit). */
  unit: string;
  /** Cost of one `unit`, or null when unknown. Partial when prices are missing. */
  costPerUnit: number | null;
  conv: Conversion;
  missing: string[];
  errors: string[];
};

export class RecipeCoster {
  private ingredients: Map<string, CostIngredient>;
  private preps: Map<string, CostPrep>;
  private menus: Map<string, CostMenu>;
  private memo = new Map<string, ComponentCost>();
  private visiting = new Set<string>();

  constructor(ingredients: Iterable<CostIngredient>, preps: Iterable<CostPrep>, menus: Iterable<CostMenu> = []) {
    this.ingredients = new Map([...ingredients].map((i) => [i.id, i]));
    this.preps = new Map([...preps].map((p) => [p.id, p]));
    this.menus = new Map([...menus].map((m) => [m.id, m]));
  }

  /** A menu item used inside another (a combo): cost of one serving, per pcs. */
  menuCost(id: string): ComponentCost {
    const key = `m:${id}`;
    const hit = this.memo.get(key);
    if (hit) return hit;
    const m = this.menus.get(id);
    if (!m) return { key, name: "(deleted menu item)", unit: "pcs", costPerUnit: null, conv: {}, missing: [], errors: ["Menu item not found"] };
    if (this.visiting.has(key)) {
      return { key, name: m.name, unit: "pcs", costPerUnit: null, conv: {}, missing: [], errors: [`"${m.name}" includes itself`] };
    }
    this.visiting.add(key);
    const r = this.costLines(m.lines);
    this.visiting.delete(key);
    const errors = [...r.errors];
    if (m.lines.length === 0) errors.push(`"${m.name}" has no recipe yet`);
    const res: ComponentCost = { key, name: m.name, unit: "pcs", costPerUnit: errors.length ? null : r.total, conv: {}, missing: r.missing, errors };
    this.memo.set(key, res);
    return res;
  }

  ingredientCost(id: string): ComponentCost {
    const key = `i:${id}`;
    const hit = this.memo.get(key);
    if (hit) return hit;
    const ing = this.ingredients.get(id);
    const res: ComponentCost = ing
      ? {
          key,
          name: ing.name,
          unit: ing.recipeUnit,
          costPerUnit: ing.effectiveCostPerRecipeUnit,
          conv: ing.conv ?? {},
          missing: ing.effectiveCostPerRecipeUnit == null ? [ing.name] : [],
          errors: [],
        }
      : { key, name: "(deleted ingredient)", unit: "g", costPerUnit: null, conv: {}, missing: [], errors: ["Ingredient not found"] };
    this.memo.set(key, res);
    return res;
  }

  prepCost(id: string): ComponentCost {
    const key = `p:${id}`;
    const hit = this.memo.get(key);
    if (hit) return hit;
    const prep = this.preps.get(id);
    if (!prep) return { key, name: "(deleted prep item)", unit: "g", costPerUnit: null, conv: {}, missing: [], errors: ["Prep item not found"] };
    if (this.visiting.has(id)) {
      return { key, name: prep.name, unit: prep.yieldUnit, costPerUnit: null, conv: prep.conv ?? {}, missing: [], errors: [`"${prep.name}" uses itself (circular recipe)`] };
    }
    this.visiting.add(id);
    const r = this.costLines(prep.lines);
    this.visiting.delete(id);
    const errors = [...r.errors];
    const okYield = prep.yieldQty > 0 && isUnit(prep.yieldUnit);
    if (!okYield) errors.push(`"${prep.name}" has no valid batch yield`);
    if (prep.lines.length === 0) errors.push(`"${prep.name}" has no recipe yet`);
    const res: ComponentCost = {
      key,
      name: prep.name,
      unit: prep.yieldUnit,
      costPerUnit: errors.length || !okYield ? null : r.total / prep.yieldQty,
      conv: prep.conv ?? {},
      missing: r.missing,
      errors,
    };
    this.memo.set(key, res);
    return res;
  }

  component(line: { ingredientId?: string | null; prepId?: string | null; menuId?: string | null }): ComponentCost {
    if (line.ingredientId) return this.ingredientCost(line.ingredientId);
    if (line.prepId) return this.prepCost(line.prepId);
    if (line.menuId) return this.menuCost(line.menuId);
    return { key: "", name: "(nothing selected)", unit: "g", costPerUnit: null, conv: {}, missing: [], errors: ["Line has no component"] };
  }

  /** Cost a list of lines (a menu item's recipe or one prep batch). */
  costLines(lines: CostLine[]): RecipeResult {
    const out: LineResult[] = [];
    const missing = new Set<string>();
    const errors: string[] = [];
    let total = 0;
    for (const l of lines) {
      const c = this.component(l);
      c.missing.forEach((m) => missing.add(m));
      const { cost, error } = lineCost(c, l.quantity, l.unit);
      if (cost != null) total += cost;
      if (error) errors.push(`${c.name}: ${error}`);
      out.push({
        kind: l.ingredientId ? "ingredient" : l.prepId ? "prep" : "menu",
        componentId: (l.ingredientId ?? l.prepId ?? l.menuId) || "",
        name: c.name,
        quantity: l.quantity,
        unit: l.unit,
        cost,
        error,
      });
    }
    const missingList = [...missing].sort();
    return { total, missing: missingList, errors: [...new Set(errors)], lines: out, complete: missingList.length === 0 && errors.length === 0 };
  }

  /** Every ingredient used anywhere in these lines (through nested preps), with its cost per unit. */
  ingredientsUsed(lines: CostLine[], acc = new Map<string, ComponentCost>(), seen = new Set<string>()): Map<string, ComponentCost> {
    for (const l of lines) {
      if (l.ingredientId) acc.set(l.ingredientId, this.ingredientCost(l.ingredientId));
      else if (l.prepId && !seen.has(l.prepId)) {
        seen.add(l.prepId);
        const p = this.preps.get(l.prepId);
        if (p) this.ingredientsUsed(p.lines, acc, seen);
      } else if (l.menuId && !seen.has(`m:${l.menuId}`)) {
        seen.add(`m:${l.menuId}`);
        const m = this.menus.get(l.menuId);
        if (m) this.ingredientsUsed(m.lines, acc, seen);
      }
    }
    return acc;
  }
}

/** Cost of `quantity` `unit` of a component (also used by the client-side builder). */
export function lineCost(c: ComponentCost | undefined, quantity: number, unit: string): { cost: number | null; error?: string } {
  if (!c) return { cost: null, error: "Choose an ingredient or prep item" };
  if (c.errors.length) return { cost: null, error: c.errors[0] };
  if (!isUnit(unit)) return { cost: null, error: `Unknown unit "${unit}"` };
  const inCompUnit = convertWith(quantity, unit, c.unit, c.conv);
  if (inCompUnit == null) return { cost: null, error: conversionHint(unit, c.unit) };
  if (!(quantity > 0)) return { cost: null };
  if (c.costPerUnit == null) return { cost: null };
  return { cost: inCompUnit * c.costPerUnit };
}

/** Units a component can be measured in, given its conversions. */
export function unitsForComponent(c: Pick<ComponentCost, "unit" | "conv">): string[] {
  return UNIT_CODES.filter((u) => convertWith(1, u, c.unit, c.conv) != null);
}

/**
 * Returns the name chain of a cycle if adding `lines` to prep `ownerId`
 * would make a prep item use itself (directly or through other preps).
 */
export function findCycle(ownerId: string, lines: { prepId?: string | null }[], preps: Map<string, { name: string; lines: { prepId?: string | null }[] }>): string[] | null {
  const ownerName = preps.get(ownerId)?.name ?? "this item";
  const stack: { id: string; path: string[] }[] = lines.filter((l) => l.prepId).map((l) => ({ id: l.prepId!, path: [ownerName] }));
  const seen = new Set<string>();
  while (stack.length) {
    const { id, path } = stack.pop()!;
    const name = preps.get(id)?.name ?? id;
    if (id === ownerId) return [...path, ownerName];
    if (seen.has(id)) continue;
    seen.add(id);
    for (const l of preps.get(id)?.lines ?? []) if (l.prepId) stack.push({ id: l.prepId, path: [...path, name] });
  }
  return null;
}
