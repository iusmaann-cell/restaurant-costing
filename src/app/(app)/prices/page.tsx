import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { PriceEntryTable } from "@/components/PriceEntryTable";
import { currentPrices, ingredientInput } from "@/lib/prices";
import { pickRestaurant } from "@/lib/queries";
import { date, todayIso, packLabel } from "@/lib/format";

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
        title="Today's ingredient prices"
        subtitle="Enter the price you paid for one pack. The app works out the cost per gram, ml or piece, and older prices stay in the history."
      />
      <PriceEntryTable
        key={selected.id}
        restaurantId={selected.id}
        currency={selected.currency}
        today={todayIso()}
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
