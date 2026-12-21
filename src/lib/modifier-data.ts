import { db } from "./db";
import { lineKey, toCostLines } from "./recipe-data";
import type { RecipeCoster } from "./recipe-cost";

export async function loadModifierGroups() {
  return db.modifierGroup.findMany({
    orderBy: { name: "asc" },
    include: {
      options: { orderBy: { sortOrder: "asc" }, include: { lines: { orderBy: { sortOrder: "asc" } } } },
      menuItems: { include: { menuItem: { select: { id: true, name: true } } } },
    },
  });
}

export type GroupWithOptions = Awaited<ReturnType<typeof loadModifierGroups>>[number];

/** Cost of each option at one restaurant. */
export function optionCosts(g: GroupWithOptions, coster: RecipeCoster) {
  return g.options.map((o) => {
    const r = coster.costLines(toCostLines(o.lines));
    return { id: o.id, name: o.name, priceDelta: Number(o.priceDelta), cost: r.total, missing: r.missing, errors: r.errors, lines: o.lines.length };
  });
}

export function groupInitial(g: GroupWithOptions) {
  return {
    id: g.id,
    name: g.name,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    options: g.options.map((o) => ({
      id: o.id,
      name: o.name,
      priceDelta: Number(o.priceDelta),
      lines: o.lines.map((l) => ({ componentKey: lineKey(l), quantity: Number(l.quantity), unit: l.unit, notes: l.notes })),
    })),
  };
}
