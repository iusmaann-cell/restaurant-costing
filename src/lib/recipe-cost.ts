// Pure recipe-costing engine. No database access: callers pass in the
// ingredients (with their current effective cost at one restaurant) and the
// prep items (with their recipe lines). Works the same on server and client.

import { isUnit, UNITS, type Dimension } from "./units";

export type CostIngredient = {
  id: string;
  name: string;
  recipeUnit: string;
  /** Cost of one USABLE recipe unit after yield, or null if no price. */
  effectiveCostPerRecipeUnit: number | null;
};

export type CostLine = {
  ingredientId?: string | null;
  prepId?: string | null;
  quantity: number;
  unit: string;
};

export type CostPrep = {
  id: string;
  name: string;
  yieldQty: number;
  yieldUnit: string;
  lines: CostLine[];
};

export type LineResult = {
  kind: "ingredient" | "prep";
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
  key: string; // "i:<id>" or "p:<id>"
  name: string;
  dimension: Dimension | null;
  /** Cost of one base unit (1 g, 1 ml or 1 pcs), or null when unknown. */
  costPerBase: number | null;
  missing: string[];
  errors: string[];
};

const dim = (u: string): Dimension | null => (isUnit(u) ? UNITS[u].dimension : null);
const toBase = (qty: number, u: string) => (isUnit(u) ? qty * UNITS[u].toBase : NaN);

export class RecipeCoster {
  private ingredients: Map<string, CostIngredient>;
  private preps: Map<string, CostPrep>;
  private memo = new Map<string, ComponentCost>();
  private visiting = new Set<string>();

  constructor(ingredients: Iterable<CostIngredient>, preps: Iterable<CostPrep>) {
    this.ingredients = new Map([...ingredients].map((i) => [i.id, i]));
    this.preps = new Map([...preps].map((p) => [p.id, p]));
  }

  ingredientCost(id: string): ComponentCost {
    const key = `i:${id}`;
    const hit = this.memo.get(key);
    if (hit) return hit;
    const ing = this.ingredients.get(id);
    let res: ComponentCost;
    if (!ing) res = { key, name: "(deleted ingredient)", dimension: null, costPerBase: null, missing: [], errors: ["Ingredient not found"] };
    else {
      const d = dim(ing.recipeUnit);
      const per = ing.effectiveCostPerRecipeUnit;
      res = {
        key,
        name: ing.name,
        dimension: d,
        costPerBase: per == null || !isUnit(ing.recipeUnit) ? null : per / UNITS[ing.recipeUnit].toBase,
        missing: per == null ? [ing.name] : [],
        errors: [],
      };
    }
    this.memo.set(key, res);
    return res;
  }

  prepCost(id: string): ComponentCost {
    const key = `p:${id}`;
    const hit = this.memo.get(key);
    if (hit) return hit;
    const prep = this.preps.get(id);
    if (!prep) return { key, name: "(deleted prep item)", dimension: null, costPerBase: null, missing: [], errors: ["Prep item not found"] };
    if (this.visiting.has(id)) {
      return { key, name: prep.name, dimension: dim(prep.yieldUnit), costPerBase: null, missing: [], errors: [`"${prep.name}" uses itself (circular recipe)`] };
    }
    this.visiting.add(id);
    const r = this.costLines(prep.lines);
    this.visiting.delete(id);
    const yieldBase = toBase(prep.yieldQty, prep.yieldUnit);
    const errors = [...r.errors];
    if (!(yieldBase > 0)) errors.push(`"${prep.name}" has no valid batch yield`);
    if (prep.lines.length === 0) errors.push(`"${prep.name}" has no recipe yet`);
    const res: ComponentCost = {
      key,
      name: prep.name,
      dimension: dim(prep.yieldUnit),
      costPerBase: errors.length || !(yieldBase > 0) ? null : r.total / yieldBase,
      missing: r.missing,
      errors,
    };
    this.memo.set(key, res);
    return res;
  }

  component(line: { ingredientId?: string | null; prepId?: string | null }): ComponentCost {
    if (line.ingredientId) return this.ingredientCost(line.ingredientId);
    if (line.prepId) return this.prepCost(line.prepId);
    return { key: "", name: "(nothing selected)", dimension: null, costPerBase: null, missing: [], errors: ["Line has no component"] };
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
      let error: string | undefined;
      if (c.errors.length) error = c.errors[0];
      else if (!isUnit(l.unit)) error = `Unknown unit "${l.unit}"`;
      else if (c.dimension && UNITS[l.unit].dimension !== c.dimension)
        error = `${c.name} is measured by ${c.dimension}, not ${UNITS[l.unit].dimension} (${l.unit})`;
      else if (!(l.quantity > 0)) error = "Quantity must be more than zero";
      let cost: number | null = null;
      if (!error && c.costPerBase != null) {
        cost = toBase(l.quantity, l.unit) * c.costPerBase;
        total += cost;
      }
      if (error) errors.push(error);
      out.push({
        kind: l.ingredientId ? "ingredient" : "prep",
        componentId: (l.ingredientId ?? l.prepId) || "",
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
}

/** Line cost from a precomputed component cost (used by the client-side builder). */
export function lineCost(c: ComponentCost | undefined, quantity: number, unit: string): { cost: number | null; error?: string } {
  if (!c) return { cost: null, error: "Choose an ingredient or prep item" };
  if (c.errors.length) return { cost: null, error: c.errors[0] };
  if (!isUnit(unit)) return { cost: null, error: `Unknown unit "${unit}"` };
  if (c.dimension && UNITS[unit].dimension !== c.dimension) return { cost: null, error: `Use a ${c.dimension} unit` };
  if (!(quantity > 0)) return { cost: null };
  if (c.costPerBase == null) return { cost: null };
  return { cost: toBase(quantity, unit) * c.costPerBase };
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
