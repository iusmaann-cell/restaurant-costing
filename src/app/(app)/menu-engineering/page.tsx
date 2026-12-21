import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { SalesUpload } from "@/components/SalesUpload";
import { DeletePeriodButton } from "@/components/DeletePeriodButton";
import { pickRestaurant } from "@/lib/queries";
import { loadPricing } from "@/lib/pricing-data";
import { netPrice } from "@/lib/pricing";
import { classify, ME_ADVICE, type MeClass, type MeInput } from "@/lib/menu-engineering";
import { date, money, num } from "@/lib/format";

const CLS_STYLE: Record<MeClass, string> = {
  Star: "bg-emerald-100 text-emerald-800",
  Plowhorse: "bg-sky-100 text-sky-800",
  Puzzle: "bg-violet-100 text-violet-800",
  Dog: "bg-red-100 text-red-800",
};

export default async function MenuEngineeringPage({ searchParams }: { searchParams: Promise<{ restaurant?: string; period?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  if (!selected) return <PageHeader title="Menu engineering" subtitle="Add a restaurant first." />;
  const periods = await db.salesPeriod.findMany({ where: { restaurantId: selected.id }, orderBy: [{ startDate: "desc" }, { createdAt: "desc" }] });
  const period = periods.find((p) => p.id === sp.period) ?? periods[0] ?? null;

  let analysis: ReturnType<typeof classify> | null = null;
  let skipped: string[] = [];
  if (period) {
    const [lines, { rows, settings }] = await Promise.all([
      db.salesLine.findMany({ where: { periodId: period.id }, include: { menuItem: { select: { name: true } } } }),
      loadPricing(selected),
    ]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const qty = new Map(lines.map((l) => [l.menuItemId, Number(l.quantity)]));
    const input: MeInput[] = [];
    for (const r of rows) {
      if (!r.current) continue;
      input.push({ id: r.id, name: r.name, category: r.category, qty: qty.get(r.id) ?? 0, net: netPrice(r.current.price, settings), cost: r.cost });
    }
    skipped = lines.filter((l) => !byId.get(l.menuItemId)?.current).map((l) => l.menuItem.name);
    analysis = classify(input);
    analysis.rows.sort((a, b) => b.totalCm - a.totalCm);
  }
  const cur = selected.currency;
  const counts = new Map<MeClass, number>();
  analysis?.rows.forEach((r) => counts.set(r.cls, (counts.get(r.cls) ?? 0) + 1));

  return (
    <>
      <PageHeader
        title="Menu engineering"
        subtitle="Upload how many of each item you sold, and see which items are Stars, Plowhorses, Puzzles and Dogs. Uses today's costs and saved menu prices."
        actions={
          <>
            {restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected.id} /></Suspense>}
            <Link href={`/api/templates/sales?restaurant=${selected.id}`} className="btn-secondary">Sales template</Link>
          </>
        }
      />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold">Upload sales for {selected.name}</h2>
        <SalesUpload restaurantId={selected.id} />
      </section>

      {periods.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-stone-500">Period:</span>
          {periods.map((p) => (
            <Link key={p.id} href={`/menu-engineering?restaurant=${selected.id}&period=${p.id}`} className={`rounded-full border px-3 py-1 ${p.id === period?.id ? "border-emerald-600 bg-emerald-50" : "border-stone-300"}`}>
              {p.name}
            </Link>
          ))}
          {period && <span className="ml-auto"><DeletePeriodButton id={period.id} restaurantId={selected.id} /></span>}
        </div>
      )}

      {period && analysis && (
        <>
          <p className="hint mb-3">
            {date(period.startDate)} to {date(period.endDate)}. {num(analysis.totalQty, 0)} items sold, sales {money(analysis.totalRevenue, cur, 0)} without GST, margin {money(analysis.totalCm, cur, 0)}.
            Popular means at least {num(analysis.popThreshold, 1)} sold (70% of an equal share). Profitable means a margin of at least {money(analysis.avgCm, cur)} per item (the sales-weighted average).
          </p>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(["Star", "Plowhorse", "Puzzle", "Dog"] as MeClass[]).map((c) => (
              <div key={c} className="card">
                <div className="flex items-center justify-between"><span className={`rounded px-2 py-0.5 text-sm font-medium ${CLS_STYLE[c]}`}>{c}</span><span className="text-2xl font-semibold">{counts.get(c) ?? 0}</span></div>
                <p className="hint mt-2">{ME_ADVICE[c]}</p>
              </div>
            ))}
          </div>
          <section className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr><th>Item</th><th>Category</th><th className="num">Sold</th><th className="num">Mix %</th><th className="num">Price ex GST</th><th className="num">Food cost</th><th className="num">Food cost %</th><th className="num">Margin each</th><th className="num">Total margin</th><th>Class</th></tr>
              </thead>
              <tbody>
                {analysis.rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/menu/${r.id}?restaurant=${selected.id}`} className="link">{r.name}</Link></td>
                    <td>{r.category ?? "—"}</td>
                    <td className="num">{num(r.qty, 0)}</td>
                    <td className="num">{num(r.mixPct, 1)}%</td>
                    <td className="num">{money(r.net, cur)}</td>
                    <td className="num">{money(r.cost, cur)}</td>
                    <td className="num">{r.foodCostPct == null ? "—" : `${num(r.foodCostPct, 1)}%`}</td>
                    <td className="num">{money(r.cm, cur)}</td>
                    <td className="num">{money(r.totalCm, cur, 0)}</td>
                    <td><span className={`rounded px-2 py-0.5 text-xs font-medium ${CLS_STYLE[r.cls]}`}>{r.cls}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {skipped.length > 0 && <p className="hint mt-2 text-amber-700">Left out because they have no saved menu price: {skipped.join(", ")}.</p>}
        </>
      )}
      {periods.length === 0 && <p className="card text-stone-500">No sales uploaded yet. Download the sales template, fill Qty Sold from your POS report, and upload it above.</p>}
    </>
  );
}
