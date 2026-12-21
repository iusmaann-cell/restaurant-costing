import { db } from "./db";
import { loadCosting } from "./recipe-data";
import { currentPrices, toDateOnly } from "./prices";
import { foodCostPct, netPrice, suggestPrice, targetFor, type PriceSettings } from "./pricing";
import type { RecipeCoster, RecipeResult } from "./recipe-cost";
import { packLabel } from "./format";

export type Restaurant = Awaited<ReturnType<typeof db.restaurant.findUniqueOrThrow>>;

export function settingsOf(r: Restaurant): PriceSettings {
  return { gstPercent: Number(r.gstPercent), includesGst: r.pricesIncludeGst, roundingStep: Number(r.roundingStep), roundingMode: r.roundingMode };
}

export type CurrentMenuPrice = {
  id: string; price: number; netPrice: number; cost: number; effectiveDate: Date; includesGst: boolean; gstPercent: number;
};

/** Latest price decision for every menu item at one restaurant. */
export async function currentMenuPrices(restaurantId: string): Promise<Map<string, CurrentMenuPrice>> {
  const rows = await db.$queryRaw<{ id: string; menuItemId: string; price: string; netPrice: string; cost: string; effectiveDate: Date; includesGst: boolean; gstPercent: string }[]>`
    SELECT DISTINCT ON ("menuItemId") id, "menuItemId", price::text, "netPrice"::text AS "netPrice", cost::text, "effectiveDate", "includesGst", "gstPercent"::text AS "gstPercent"
    FROM "MenuPrice" WHERE "restaurantId" = ${restaurantId}
    ORDER BY "menuItemId", "effectiveDate" DESC, "createdAt" DESC`;
  return new Map(
    rows.map((r) => [
      r.menuItemId,
      { id: r.id, price: Number(r.price), netPrice: Number(r.netPrice), cost: Number(r.cost), effectiveDate: r.effectiveDate, includesGst: r.includesGst, gstPercent: Number(r.gstPercent) },
    ]),
  );
}

const toLines = (ls: { ingredientId: string | null; componentPrepId: string | null; quantity: unknown; unit: string }[]) =>
  ls.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, quantity: Number(l.quantity), unit: l.unit }));

export type PricingRow = {
  id: string; name: string; code: string | null; category: string | null;
  cost: number; costComplete: boolean; missing: string[]; errors: string[]; hasRecipe: boolean;
  target: number; suggested: number | null;
  current: (CurrentMenuPrice & { foodCostPctNow: number | null; foodCostPctThen: number | null; costChangePct: number | null }) | null;
};

/** Everything the pricing screen needs for one restaurant. */
export async function loadPricing(restaurant: Restaurant) {
  const settings = settingsOf(restaurant);
  const [{ coster }, items, catTargets, current] = await Promise.all([
    loadCosting(restaurant.id),
    db.menuItem.findMany({
      where: { active: true, restaurants: { some: { restaurantId: restaurant.id } } },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    db.categoryTarget.findMany({ where: { restaurantId: restaurant.id } }),
    currentMenuPrices(restaurant.id),
  ]);
  const cats = new Map(catTargets.map((c) => [c.category, Number(c.targetFoodCostPct)]));
  const rows: PricingRow[] = items.map((m) => {
    const r = coster.costLines(toLines(m.lines));
    const target = targetFor({ targetFoodCostPct: m.targetFoodCostPct == null ? null : Number(m.targetFoodCostPct), category: m.category }, cats, Number(restaurant.targetFoodCostPct));
    const cur = current.get(m.id);
    return {
      id: m.id, name: m.name, code: m.code, category: m.category,
      cost: r.total, costComplete: r.complete && m.lines.length > 0, missing: r.missing, errors: r.errors, hasRecipe: m.lines.length > 0,
      target,
      suggested: suggestPrice(r.total, target, settings)?.rounded ?? null,
      current: cur
        ? {
            ...cur,
            // Re-derive net with today's GST settings so the % stays comparable if GST changed.
            foodCostPctNow: foodCostPct(r.total, netPrice(cur.price, { gstPercent: cur.gstPercent, includesGst: cur.includesGst })),
            foodCostPctThen: foodCostPct(cur.cost, cur.netPrice),
            costChangePct: cur.cost > 0 ? ((r.total - cur.cost) / cur.cost) * 100 : null,
          }
        : null,
    };
  });
  return { settings, rows, categoryTargets: cats, coster, items };
}

export type Snapshot = {
  currency: string;
  lines: { name: string; kind: string; quantity: number; unit: string; cost: number | null; error?: string }[];
  ingredients: { id: string; name: string; pack: string; price: number | null; priceDate: string | null; unit: string; costPerUnit: number | null }[];
  missing: string[];
  errors: string[];
};

type SnapshotCtx = {
  currency: string;
  ingredients: Map<string, Parameters<typeof packLabel>[0] & { id: string; name: string }>;
  prices: Awaited<ReturnType<typeof currentPrices>>;
};

export async function snapshotContext(restaurant: Restaurant): Promise<SnapshotCtx> {
  const [ings, prices] = await Promise.all([db.ingredient.findMany(), currentPrices(restaurant.id)]);
  return { currency: restaurant.currency, ingredients: new Map(ings.map((i) => [i.id, i])), prices };
}

export function buildSnapshot(ctx: SnapshotCtx, coster: RecipeCoster, lines: ReturnType<typeof toLines>, result: RecipeResult): Snapshot {
  const used = coster.ingredientsUsed(lines);
  return {
    currency: ctx.currency,
    lines: result.lines.map((l) => ({ name: l.name, kind: l.kind, quantity: l.quantity, unit: l.unit, cost: l.cost, error: l.error })),
    ingredients: [...used.entries()]
      .flatMap(([id, c]) => {
        const i = ctx.ingredients.get(id);
        if (!i) return [];
        const p = ctx.prices.get(id);
        return [{ id, name: i.name, pack: packLabel(i), price: p?.price ?? null, priceDate: p ? p.effectiveDate.toISOString().slice(0, 10) : null, unit: c.unit, costPerUnit: c.costPerUnit }];
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    missing: result.missing,
    errors: result.errors,
  };
}

export type PriceEntry = { menuItemId: string; price: number; note?: string | null; effectiveDate?: string | null };

/**
 * Saves price decisions for one restaurant. Costs and snapshots are always
 * computed here on the server from current data, never taken from the client.
 */
export async function createPriceDecisions(restaurant: Restaurant, entries: PriceEntry[], defaultDate: string | null, source: "manual" | "import") {
  const { coster, items, categoryTargets, settings } = await loadPricing(restaurant);
  const allItems = await db.menuItem.findMany({ where: { id: { in: entries.map((e) => e.menuItemId) } }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  const byId = new Map([...items, ...allItems].map((m) => [m.id, m]));
  const ctx = await snapshotContext(restaurant);
  const data = [];
  for (const e of entries) {
    const m = byId.get(e.menuItemId);
    if (!m) throw new Error("Menu item not found");
    const lines = toLines(m.lines);
    const r = coster.costLines(lines);
    const net = netPrice(e.price, settings);
    const target = targetFor({ targetFoodCostPct: m.targetFoodCostPct == null ? null : Number(m.targetFoodCostPct), category: m.category }, categoryTargets, Number(restaurant.targetFoodCostPct));
    const fc = foodCostPct(r.total, net);
    data.push({
      restaurantId: restaurant.id,
      menuItemId: m.id,
      price: e.price,
      includesGst: settings.includesGst,
      gstPercent: settings.gstPercent,
      netPrice: net,
      cost: r.total,
      foodCostPct: fc == null ? null : Math.min(fc, 99999),
      targetPct: target,
      costComplete: r.complete && m.lines.length > 0,
      snapshot: buildSnapshot(ctx, coster, lines, r),
      effectiveDate: toDateOnly(e.effectiveDate ?? defaultDate),
      note: e.note?.trim() || null,
      source,
    });
  }
  await db.menuPrice.createMany({ data });
  return data.length;
}
