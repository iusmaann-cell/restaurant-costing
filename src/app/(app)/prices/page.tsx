import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { PriceEntryTable } from "@/components/PriceEntryTable";
import { currentPrices, ingredientInput } from "@/lib/prices";
import { pickRestaurant } from "@/lib/queries";
import { date, isoDate, packLabel } from "@/lib/format";

export default async function PricesPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  if (!selected)
    return (
      <>
        <PageHeader title="Price entry" />
        <div className="card">Add a restaurant first. <Link href="/restaurants/new" className="link">Add restaurant</Link></div>
      </>
    );
  const [ingredients, suppliers, prices] = await Promise.all([
    db.ingredient.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    currentPrices(selected.id),
  ]);
  return (
    <>
      <PageHeader
        title="Price entry"
        subtitle="Type new prices for anything that changed and save them all at once. Older prices stay in the history."
        actions={<Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected.id} /></Suspense>}
      />
      <PriceEntryTable
        restaurantId={selected.id}
        currency={selected.currency}
        today={isoDate(new Date())}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        rows={ingredients.map((i) => {
          const p = prices.get(i.id);
          return {
            id: i.id, name: i.name, category: i.category, purchaseUnit: i.purchaseUnit,
            ...ingredientInput(i), packCount: Number(i.packCount), density: Number(i.density), packLabel: packLabel(i),
            currentPrice: p?.price ?? null, currentDate: p ? date(p.effectiveDate) : null,
          };
        })}
      />
    </>
  );
}
