import { db } from "./db";
import { currentPrices } from "./prices";
import { loadChannelView } from "./channel-data";
import type { Restaurant } from "./pricing-data";

export const DRIFT_PCT = 5;
export const SPIKE_PCT = 10;
const SPIKE_DAYS = 60;

export type Alert = {
  level: "high" | "medium" | "low";
  kind: "over-target" | "cost-drift" | "price-spike" | "missing-price" | "no-recipe" | "no-price" | "channel-loss";
  title: string;
  detail: string;
  href: string;
};

export const ALERT_KINDS: Record<Alert["kind"], string> = {
  "over-target": "Food cost above target",
  "channel-loss": "Losing money on a channel",
  "cost-drift": "Cost changed since price was set",
  "price-spike": "Ingredient price jump",
  "missing-price": "Ingredient without a price",
  "no-recipe": "Menu item without a recipe",
  "no-price": "Menu item without a price",
};

const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

export async function restaurantAlerts(r: Restaurant): Promise<Alert[]> {
  const q = `?restaurant=${r.id}`;
  const [{ items: channelItems, channels, rows }, prices, ingredients] = await Promise.all([
    loadChannelView(r),
    currentPrices(r.id),
    db.ingredient.findMany({ where: { active: true }, select: { id: true, name: true } }),
  ]);
  const out: Alert[] = [];

  for (const x of rows) {
    const href = `/menu/${x.id}${q}`;
    if (!x.hasRecipe) out.push({ level: "medium", kind: "no-recipe", title: x.name, detail: "Add the recipe so it can be costed.", href });
    else if (!x.current) out.push({ level: "low", kind: "no-price", title: x.name, detail: x.suggested ? `Suggested price ${x.suggested.toLocaleString()}.` : "Set a price on Menu pricing.", href: `/pricing${q}` });
    if (x.current?.foodCostPctNow != null && x.current.foodCostPctNow > x.target + 0.05)
      out.push({
        level: x.current.foodCostPctNow > x.target + 5 ? "high" : "medium",
        kind: "over-target",
        title: x.name,
        detail: `Food cost ${x.current.foodCostPctNow.toFixed(1)}% vs target ${x.target}%.${x.suggested ? ` Suggested price ${x.suggested.toLocaleString()}.` : ""}`,
        href: `/pricing${q}`,
      });
    if (x.current?.costChangePct != null && Math.abs(x.current.costChangePct) >= DRIFT_PCT)
      out.push({
        level: x.current.costChangePct > 0 ? "medium" : "low",
        kind: "cost-drift",
        title: x.name,
        detail: `Cost ${pct(x.current.costChangePct)} since the price was set (${x.current.cost.toFixed(2)} → ${x.cost.toFixed(2)}).`,
        href,
      });
  }

  for (const it of channelItems)
    it.byChannel.forEach((c, k) => {
      if (c.margin < 0)
        out.push({ level: "high", kind: "channel-loss", title: `${it.name} on ${channels[k].name}`, detail: `Margin ${c.margin.toFixed(2)} after commission and packaging.`, href: `/channels${q}` });
    });

  const since = new Date(Date.now() - SPIKE_DAYS * 86400_000);
  const names = new Map(ingredients.map((i) => [i.id, i.name]));
  for (const p of prices.values()) {
    if (p.changePct != null && Math.abs(p.changePct) >= SPIKE_PCT && p.effectiveDate >= since && names.has(p.ingredientId))
      out.push({
        level: p.changePct > 0 ? "medium" : "low",
        kind: "price-spike",
        title: names.get(p.ingredientId)!,
        detail: `${pct(p.changePct)}: ${p.previousPrice?.toLocaleString()} → ${p.price.toLocaleString()} on ${p.effectiveDate.toISOString().slice(0, 10)}.`,
        href: `/ingredients/${p.ingredientId}`,
      });
  }

  const missing = [...new Set(rows.flatMap((x) => x.missing))].sort();
  for (const m of missing) {
    const ing = ingredients.find((i) => i.name === m);
    out.push({ level: "medium", kind: "missing-price", title: m, detail: "Used in a recipe but has no price here.", href: ing ? `/ingredients/${ing.id}` : `/prices${q}` });
  }
  const order = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
