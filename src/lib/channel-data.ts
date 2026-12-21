import { db } from "./db";
import { loadPricing, type Restaurant } from "./pricing-data";
import { toCostLines } from "./recipe-data";
import { channelEconomics, priceForMargin, type ChannelResult } from "./channels";

export async function activeChannels() {
  const rows = await db.channel.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  return rows.map((c) => ({ id: c.id, name: c.name, markupPct: Number(c.markupPct), commissionPct: Number(c.commissionPct), usesPackaging: c.usesPackaging }));
}
export type ChannelRow = Awaited<ReturnType<typeof activeChannels>>[number];

export type ChannelItem = {
  id: string; name: string; category: string | null;
  menuPrice: number | null; foodCost: number; packagingCost: number; complete: boolean;
  byChannel: (ChannelResult & { matchPrice: number | null })[];
};

/** Profit of every priced menu item on every active channel at one restaurant. */
export async function loadChannelView(restaurant: Restaurant) {
  const [{ settings, rows, coster }, channels, packaging] = await Promise.all([
    loadPricing(restaurant),
    activeChannels(),
    db.recipeLine.findMany({ where: { packagingMenuItemId: { not: null } } }),
  ]);
  const packByItem = new Map<string, typeof packaging>();
  for (const l of packaging) packByItem.set(l.packagingMenuItemId!, [...(packByItem.get(l.packagingMenuItemId!) ?? []), l]);
  const base = channels.find((c) => !c.commissionPct && !c.markupPct && !c.usesPackaging) ?? channels[0];

  const items: ChannelItem[] = rows.map((r) => {
    const pack = packByItem.get(r.id);
    const packCost = pack ? coster.costLines(toCostLines(pack)).total : 0;
    const menuPrice = r.current?.price ?? null;
    const baseMargin = menuPrice != null && base ? channelEconomics(menuPrice, r.cost, packCost, base, settings).margin : null;
    return {
      id: r.id, name: r.name, category: r.category,
      menuPrice, foodCost: r.cost, packagingCost: packCost, complete: r.costComplete,
      byChannel:
        menuPrice == null
          ? []
          : channels.map((c) => ({
              ...channelEconomics(menuPrice, r.cost, packCost, c, settings),
              matchPrice: baseMargin != null && c !== base ? priceForMargin(baseMargin, r.cost, packCost, c, settings) : null,
            })),
    };
  });
  return { settings, channels, items, base, rows };
}
