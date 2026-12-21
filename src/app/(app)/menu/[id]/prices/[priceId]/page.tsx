import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { loadCosting } from "@/lib/recipe-data";
import { costFor, currentPrices } from "@/lib/prices";
import type { Snapshot } from "@/lib/pricing-data";
import { date, money, num, unitMoney } from "@/lib/format";
import { Change } from "@/components/Change";
import { pctChange } from "@/lib/costing";

export default async function SnapshotPage({ params }: { params: Promise<{ id: string; priceId: string }> }) {
  const { id, priceId } = await params;
  const p = await db.menuPrice.findUnique({ where: { id: priceId }, include: { restaurant: true, menuItem: { include: { lines: { orderBy: { sortOrder: "asc" } } } } } });
  if (!p || p.menuItemId !== id) notFound();
  const snap = p.snapshot as unknown as Snapshot;
  const cur = p.restaurant.currency;

  // Today's cost for comparison.
  const [{ coster }, prices, ings] = await Promise.all([
    loadCosting(p.restaurantId),
    currentPrices(p.restaurantId),
    db.ingredient.findMany({ where: { id: { in: snap.ingredients.map((i) => i.id) } } }),
  ]);
  const now = coster.costLines(p.menuItem.lines.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, quantity: Number(l.quantity), unit: l.unit })));
  const ingNow = new Map(ings.map((i) => [i.id, { price: prices.get(i.id)?.price ?? null, eff: costFor(prices.get(i.id)?.price, i)?.effectiveCostPerRecipeUnit ?? null }]));

  return (
    <>
      <PageHeader
        title={`${p.menuItem.name}: price set ${date(p.effectiveDate)}`}
        subtitle={<>{p.restaurant.name} · <Link className="link" href={`/menu/${id}?restaurant=${p.restaurantId}`}>back to item</Link></>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <div className="card"><div className="hint">Menu price</div><div className="text-2xl font-semibold">{money(Number(p.price), cur, 0)}</div><div className="hint">{p.includesGst ? `incl. ${Number(p.gstPercent)}% GST` : "excl. GST"}, net {money(Number(p.netPrice), cur)}</div></div>
        <div className="card"><div className="hint">Cost then</div><div className="text-2xl font-semibold">{money(Number(p.cost), cur)}</div>{!p.costComplete && <div className="text-xs text-amber-700">incomplete</div>}</div>
        <div className="card"><div className="hint">Food cost then</div><div className="text-2xl font-semibold">{p.foodCostPct == null ? "—" : `${Number(p.foodCostPct).toFixed(1)}%`}</div><div className="hint">target {Number(p.targetPct)}%</div></div>
        <div className="card"><div className="hint">Cost today</div><div className="text-2xl font-semibold">{money(now.total, cur)}</div><div className="text-sm"><Change pct={pctChange(now.total, Number(p.cost))} /></div></div>
      </div>
      {p.note && <p className="card mb-6 text-sm">Note: {p.note}</p>}
      <section className="card mb-6 overflow-x-auto">
        <h2 className="mb-2 font-semibold">Recipe cost when the price was set</h2>
        <table className="table">
          <thead><tr><th>Component</th><th className="num">Qty</th><th className="num">Cost then</th><th className="num">Share</th></tr></thead>
          <tbody>
            {snap.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.name}{l.kind === "prep" && <span className="ml-1 text-xs text-violet-700">prep</span>}</td>
                <td className="num">{num(l.quantity, 4)} {l.unit}</td>
                <td className="num">{l.cost == null ? (l.error ? <span className="text-red-700">{l.error}</span> : "—") : money(l.cost, cur)}</td>
                <td className="num text-stone-500">{l.cost != null && Number(p.cost) > 0 ? `${((l.cost / Number(p.cost)) * 100).toFixed(0)}%` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-semibold">Ingredient prices used</h2>
        <table className="table">
          <thead><tr><th>Ingredient</th><th>Purchase unit</th><th className="num">Price then</th><th>Price date</th><th className="num">Cost per usable unit then</th><th className="num">Price today</th><th className="num">Change</th></tr></thead>
          <tbody>
            {snap.ingredients.map((i) => {
              const n = ingNow.get(i.id);
              return (
                <tr key={i.id}>
                  <td><Link className="link" href={`/ingredients/${i.id}?restaurant=${p.restaurantId}`}>{i.name}</Link></td>
                  <td>{i.pack}</td>
                  <td className="num">{i.price == null ? <span className="text-amber-700">no price</span> : money(i.price, cur)}</td>
                  <td>{i.priceDate ? date(i.priceDate) : "—"}</td>
                  <td className="num">{i.costPerUnit == null ? "—" : `${unitMoney(i.costPerUnit, cur)} / ${i.unit}`}</td>
                  <td className="num">{n?.price == null ? "—" : money(n.price, cur)}</td>
                  <td className="num"><Change pct={i.price != null && n?.price != null ? pctChange(n.price, i.price) : null} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
