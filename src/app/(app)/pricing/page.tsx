import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { PricingTable } from "@/components/PricingTable";
import { loadPricing } from "@/lib/pricing-data";
import { pickRestaurant } from "@/lib/queries";
import { isoDate } from "@/lib/format";
import { ROUNDING_MODES } from "@/lib/pricing";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  if (!selected)
    return (
      <>
        <PageHeader title="Menu pricing" />
        <div className="card">Add a restaurant first. <Link href="/restaurants/new" className="link">Add restaurant</Link></div>
      </>
    );
  const { rows, settings } = await loadPricing(selected);
  const mode = ROUNDING_MODES.find((m) => m.value === settings.roundingMode)?.label ?? settings.roundingMode;
  return (
    <>
      <PageHeader
        title="Menu pricing"
        subtitle={
          <>
            Target {Number(selected.targetFoodCostPct)}% · GST {settings.gstPercent}% {settings.includesGst ? "included in" : "added to"} menu prices · {mode.toLowerCase()}
            {settings.roundingMode !== "none" && ` to ${settings.roundingStep}`} · <Link href={`/restaurants/${selected.id}`} className="link">change</Link>
          </>
        }
        actions={
          <>
            <a href={`/api/templates/menu-prices?restaurant=${selected.id}`} className="btn-secondary">Export / Excel template</a>
            <Link href={`/import?kind=menu-prices`} className="btn-secondary">Bulk upload</Link>
            <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected.id} /></Suspense>
          </>
        }
      />
      <PricingTable restaurantId={selected.id} currency={selected.currency} today={isoDate(new Date())} settings={settings} rows={rows} />
    </>
  );
}
