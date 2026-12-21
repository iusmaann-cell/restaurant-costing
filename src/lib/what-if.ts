// Pure "what if prices change" maths, run in the browser.
import { RecipeCoster, type CostIngredient, type CostLine, type CostMenu, type CostPrep } from "./recipe-cost";
import { foodCostPct, netPrice, suggestPrice, type PriceSettings } from "./pricing";

export type Change = { scope: "all" | "category" | "ingredient"; target: string; pct: number };

export type WhatIfItem = { id: string; name: string; category: string | null; lines: CostLine[]; price: number | null; target: number };

export type WhatIfInput = {
  settings: PriceSettings;
  ingredients: (CostIngredient & { category: string | null })[];
  preps: CostPrep[];
  menus: CostMenu[];
  items: WhatIfItem[];
};

/** Percentage change for one ingredient: changes add up (e.g. all +5% and Meat +10% = +15%). */
export function changeFor(ing: { id: string; category: string | null }, changes: Change[]): number {
  return changes.reduce((s, c) => {
    if (c.scope === "all") return s + c.pct;
    if (c.scope === "category" && ing.category === c.target) return s + c.pct;
    if (c.scope === "ingredient" && ing.id === c.target) return s + c.pct;
    return s;
  }, 0);
}

export function simulate(input: WhatIfInput, changes: Change[]) {
  const before = new RecipeCoster(input.ingredients, input.preps, input.menus);
  const after = new RecipeCoster(
    input.ingredients.map((i) => {
      const p = changeFor(i, changes);
      return { ...i, effectiveCostPerRecipeUnit: i.effectiveCostPerRecipeUnit == null ? null : i.effectiveCostPerRecipeUnit * (1 + p / 100) };
    }),
    input.preps,
    input.menus,
  );
  const rows = input.items.map((it) => {
    const c0 = before.costLines(it.lines).total;
    const c1 = after.costLines(it.lines).total;
    const net = it.price == null ? null : netPrice(it.price, input.settings);
    return {
      ...it,
      costBefore: c0,
      costAfter: c1,
      changePct: c0 > 0 ? ((c1 - c0) / c0) * 100 : null,
      fcBefore: net == null ? null : foodCostPct(c0, net),
      fcAfter: net == null ? null : foodCostPct(c1, net),
      suggested: suggestPrice(c1, it.target, input.settings)?.rounded ?? null,
    };
  });
  const priced = rows.filter((r) => r.price != null);
  const totalNet = priced.reduce((s, r) => s + netPrice(r.price!, input.settings), 0);
  const avg = (k: "costBefore" | "costAfter") => (totalNet > 0 ? (priced.reduce((s, r) => s + r[k], 0) / totalNet) * 100 : null);
  return { rows, avgBefore: avg("costBefore"), avgAfter: avg("costAfter") };
}
