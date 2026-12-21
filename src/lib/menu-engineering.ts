// Menu engineering (Kasavana & Smith): popularity vs contribution margin.

export type MeInput = { id: string; name: string; category: string | null; qty: number; net: number; cost: number };
export type MeClass = "Star" | "Plowhorse" | "Puzzle" | "Dog";

export const ME_ADVICE: Record<MeClass, string> = {
  Star: "Popular and profitable. Keep quality and visibility; test small price rises.",
  Plowhorse: "Popular but low margin. Raise the price a little or cut the recipe cost.",
  Puzzle: "Profitable but few sell. Promote it, rename it, or move it on the menu.",
  Dog: "Low sales and low margin. Rework it or take it off the menu.",
};

export function classify(items: MeInput[]) {
  const sold = items;
  const n = sold.length;
  const totalQty = sold.reduce((s, i) => s + i.qty, 0);
  const totalCm = sold.reduce((s, i) => s + (i.net - i.cost) * i.qty, 0);
  const avgCm = totalQty > 0 ? totalCm / totalQty : 0;
  const popThreshold = n > 0 ? (totalQty / n) * 0.7 : 0;
  const rows = sold.map((i) => {
    const cm = i.net - i.cost;
    const highPop = i.qty >= popThreshold;
    const highCm = cm >= avgCm;
    const cls: MeClass = highPop ? (highCm ? "Star" : "Plowhorse") : highCm ? "Puzzle" : "Dog";
    return {
      ...i,
      cm,
      totalCm: cm * i.qty,
      mixPct: totalQty > 0 ? (i.qty / totalQty) * 100 : 0,
      foodCostPct: i.net > 0 ? (i.cost / i.net) * 100 : null,
      cls,
    };
  });
  return { rows, avgCm, popThreshold, totalQty, totalCm, totalRevenue: sold.reduce((s, i) => s + i.net * i.qty, 0) };
}
