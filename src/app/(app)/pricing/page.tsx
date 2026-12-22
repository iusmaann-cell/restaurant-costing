import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { PricingTable } from "@/components/PricingTable";
import { loadPricing } from "@/lib/pricing-data";
import { pickRestaurant } from "@/lib/queries";
import { todayIso } from "@/lib/format";
import { ROUNDING_MODES } from "@/lib/pricing";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  if (!selected)
    return (
      <>
        <PageHeader title="Menu prices" />
        <div className="card">Add a restaurant first. <Link href="/restaurants/new" className="link">Add restaurant</Link></div>
      </>
    );
  const { rows, settings } = await loadPricing(selected);
  const mode = ROUNDING_MODES.find((m) => m.value === settings.roundingMode)?.label ?? settings.roundingMode;
  return (
    <>
      <PageHeader
        title="Menu prices"
        subtitle={
          <>
            Target {Number(selected.targetFoodCostPct)}% food cost. GST {settings.gstPercent}% is {settings.includesGst ? "included in" : "added to"} menu prices. Suggested prices: {mode.toLowerCase()}
            {settings.roundingMode !== "none" && `, step ${settings.roundingStep}`}.
          </>
        }
        actions={
          <>
            <Link href="/what-if" className="btn-secondary md:hidden">What-if</Link>
            <a href={`/api/templates/menu-prices?restaurant=${selected.id}`} className="btn-secondary">Export to Excel</a>
            <Link href={`/import?kind=menu-prices`} className="btn-secondary">Bulk upload</Link>
          </>
        }
      />
      <PricingTable key={selected.id} restaurantId={selected.id} currency={selected.currency} today={todayIso()} settings={settings} rows={rows} />
    </>
  );
}
