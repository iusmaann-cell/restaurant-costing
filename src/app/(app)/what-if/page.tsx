import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { WhatIf } from "@/components/WhatIf";
import { pickRestaurant } from "@/lib/queries";
import { loadPricing } from "@/lib/pricing-data";
import { toCostLines } from "@/lib/recipe-data";
import type { WhatIfInput } from "@/lib/what-if";

export default async function WhatIfPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const { restaurants, selected } = await pickRestaurant((await searchParams).restaurant);
  if (!selected) return <PageHeader title="What-if" subtitle="Add a restaurant first." />;
  const { settings, rows, items, costing } = await loadPricing(selected);
  const cat = new Map(costing.ingredients.map((i) => [i.id, i.category]));
  const lines = new Map(items.map((m) => [m.id, toCostLines(m.lines)]));
  const input: WhatIfInput = {
    settings,
    ingredients: costing.costIngredients.map((i) => ({ ...i, category: cat.get(i.id) ?? null })),
    preps: costing.costPreps,
    menus: costing.costMenus,
    items: rows.map((r) => ({ id: r.id, name: r.name, category: r.category, lines: lines.get(r.id) ?? [], price: r.current?.price ?? null, target: r.target })),
  };
  return (
    <>
      <PageHeader
        title="What-if"
        subtitle="See what happens to your costs and food cost % if ingredient prices go up or down."
        actions={restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected.id} /></Suspense>}
      />
      <WhatIf input={input} currency={selected.currency} restaurantId={selected.id} />
    </>
  );
}
