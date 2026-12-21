// Pure pricing maths: GST, food cost %, suggested prices and rounding.

export type RoundingMode = "none" | "nearest" | "up" | "ending9";

export const ROUNDING_MODES: { value: RoundingMode; label: string }[] = [
  { value: "up", label: "Round up" },
  { value: "nearest", label: "Round to nearest" },
  { value: "ending9", label: "Round up, end in 9 (e.g. 499)" },
  { value: "none", label: "No rounding" },
];

export type PriceSettings = { gstPercent: number; includesGst: boolean; roundingStep: number; roundingMode: string };

/** Price excluding GST. */
export function netPrice(menuPrice: number, s: Pick<PriceSettings, "gstPercent" | "includesGst">): number {
  return s.includesGst ? menuPrice / (1 + s.gstPercent / 100) : menuPrice;
}

/** Price as shown on the menu for a net (ex-GST) price. */
export function menuPrice(net: number, s: Pick<PriceSettings, "gstPercent" | "includesGst">): number {
  return s.includesGst ? net * (1 + s.gstPercent / 100) : net;
}

export function roundPrice(x: number, step: number, mode: string): number {
  if (!(step > 0) || mode === "none") return Math.round(x * 100) / 100;
  const eps = 1e-9;
  if (mode === "nearest") return Math.round(x / step) * step;
  if (mode === "ending9") {
    // Smallest price ending in 9 (step - 1, e.g. 499 for step 100, 489 for step 10) that is >= x
    let p = Math.ceil((x + 1) / step - eps) * step - 1;
    if (p < x - eps) p += step;
    return p;
  }
  return Math.ceil(x / step - eps) * step; // up
}

/** Food cost as a % of the net (ex-GST) selling price. */
export function foodCostPct(cost: number, net: number): number | null {
  return net > 0 ? (cost / net) * 100 : null;
}

/** Suggested menu price for a target food cost %. */
export function suggestPrice(cost: number, targetPct: number, s: PriceSettings): { net: number; raw: number; rounded: number } | null {
  if (!(cost > 0) || !(targetPct > 0)) return null;
  const net = cost / (targetPct / 100);
  const raw = menuPrice(net, s);
  return { net, raw, rounded: roundPrice(raw, s.roundingStep, s.roundingMode) };
}

/** Item target, else category target, else the restaurant's target. */
export function targetFor(item: { targetFoodCostPct?: number | null; category?: string | null }, categoryTargets: Map<string, number>, restaurantTarget: number): number {
  if (item.targetFoodCostPct != null) return item.targetFoodCostPct;
  if (item.category && categoryTargets.has(item.category)) return categoryTargets.get(item.category)!;
  return restaurantTarget;
}
