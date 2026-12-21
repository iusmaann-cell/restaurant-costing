import { db } from "./db";
import { pick, str, toIsoDate, toNumber, type RawRow } from "./excel";
import type { Preview, PreviewRow, RowStatus } from "./import";
import { createPriceDecisions, currentMenuPrices, loadPricing, type PriceEntry } from "./pricing-data";
import { foodCostPct, netPrice } from "./pricing";

const lc = (s: string) => s.trim().toLowerCase();

export type MenuPricePlan = { preview: Preview; byRestaurant: Map<string, PriceEntry[]> };

export async function planMenuPrices(raw: RawRow[], defaultRestaurantId?: string): Promise<MenuPricePlan> {
  const [restaurants, items] = await Promise.all([
    db.restaurant.findMany({ where: { active: true } }),
    db.menuItem.findMany({ include: { restaurants: true } }),
  ]);
  const restByKey = new Map<string, (typeof restaurants)[number]>();
  for (const r of restaurants) {
    restByKey.set(lc(r.name), r);
    if (r.code) restByKey.set(lc(r.code), r);
  }
  const itemByKey = new Map<string, (typeof items)[number]>();
  for (const m of items) {
    itemByKey.set(lc(m.name), m);
    if (m.code) itemByKey.set(lc(m.code), m);
  }
  const pricing = new Map<string, Awaited<ReturnType<typeof loadPricing>>>();
  const current = new Map<string, Awaited<ReturnType<typeof currentMenuPrices>>>();
  const seen = new Map<string, number>();
  const rows: PreviewRow[] = [];
  const byRestaurant = new Map<string, PriceEntry[]>();

  for (const r of raw) {
    const v = r.values;
    const restKey = str(pick(v, "restaurant", "branch"));
    const itemKey = str(pick(v, "menu item", "item", "name"));
    const codeKey = str(pick(v, "code", "item code"));
    const priceRaw = pick(v, "new price", "price");
    const dateRaw = pick(v, "effective date", "date");
    const note = str(pick(v, "note", "notes")) ?? null;
    const restaurant = restKey ? restByKey.get(lc(restKey)) : restaurants.find((x) => x.id === defaultRestaurantId);
    const item = (codeKey && itemByKey.get(lc(codeKey))) || (itemKey && itemByKey.get(lc(itemKey))) || undefined;
    const price = toNumber(priceRaw);
    const iso = toIsoDate(dateRaw);
    const cells = [restaurant?.name ?? restKey ?? "", item?.name ?? itemKey ?? "", priceRaw == null ? "" : String(priceRaw), iso ?? ""];
    if (price === undefined) {
      rows.push({ rowNumber: r.rowNumber, status: "skip", messages: ["No new price"], cells });
      continue;
    }
    const errs: string[] = [];
    if (!restaurant) errs.push(restKey ? `Unknown restaurant "${restKey}"` : "Restaurant is missing");
    if (!item) errs.push(itemKey || codeKey ? `Unknown menu item "${itemKey ?? codeKey}"` : "Menu item is missing");
    if (Number.isNaN(price) || !(price > 0)) errs.push(`Price "${String(priceRaw)}" is not a valid number`);
    if (iso === null) errs.push(`Date "${String(dateRaw)}" is not valid`);
    if (restaurant && item && !item.restaurants.some((x) => x.restaurantId === restaurant.id)) errs.push(`${item.name} is not sold at ${restaurant.name}. Tick the restaurant on the menu item first`);
    if (restaurant && item && !errs.length) {
      const k = `${restaurant.id}|${item.id}`;
      if (seen.has(k)) errs.push(`Same item and restaurant as row ${seen.get(k)}`);
      seen.set(k, r.rowNumber);
    }
    if (errs.length) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages: errs, cells });
      continue;
    }
    if (!pricing.has(restaurant!.id)) {
      pricing.set(restaurant!.id, await loadPricing(restaurant!));
      current.set(restaurant!.id, await currentMenuPrices(restaurant!.id));
    }
    const pr = pricing.get(restaurant!.id)!;
    const cur = current.get(restaurant!.id)!.get(item!.id);
    if (cur && Math.abs(cur.price - price!) < 0.005) {
      rows.push({ rowNumber: r.rowNumber, status: "unchanged", messages: ["Same as current price, not saved again"], cells });
      continue;
    }
    const row = pr.rows.find((x) => x.id === item!.id);
    const messages: string[] = [];
    if (row) {
      const fc = foodCostPct(row.cost, netPrice(price!, pr.settings));
      if (fc != null) messages.push(`Food cost ${fc.toFixed(1)}% (target ${row.target}%)`);
      if (fc != null && fc > row.target + 0.05) messages.push("Above target");
      if (!row.costComplete) messages.push("Cost is incomplete");
    }
    if (cur) messages.unshift(`Was ${cur.price.toLocaleString("en-US")}`);
    rows.push({ rowNumber: r.rowNumber, status: cur ? "update" : "new", messages, cells });
    const list = byRestaurant.get(restaurant!.id) ?? [];
    list.push({ menuItemId: item!.id, price: price!, note, effectiveDate: iso ?? null });
    byRestaurant.set(restaurant!.id, list);
  }
  const counts = { new: 0, update: 0, unchanged: 0, skip: 0, error: 0 } as Record<RowStatus, number>;
  rows.forEach((r) => counts[r.status]++);
  return { preview: { kind: "menu-prices", columns: ["Restaurant", "Menu item", "New price", "Date"], rows, counts }, byRestaurant };
}

export async function applyMenuPrices(plan: MenuPricePlan) {
  let created = 0;
  for (const [restaurantId, entries] of plan.byRestaurant) {
    const restaurant = await db.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });
    created += await createPriceDecisions(restaurant, entries, null, "import");
  }
  return { created, updated: 0 };
}
