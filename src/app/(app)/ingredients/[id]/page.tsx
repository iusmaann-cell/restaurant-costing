import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { activeRestaurants } from "@/lib/queries";
import { PageHeader } from "@/components/PageHeader";
import { PriceForm } from "@/components/PriceForm";
import { DeletePriceButton } from "@/components/DeletePriceButton";
import { Change } from "@/components/Change";
import { costFor } from "@/lib/prices";
import { pctChange } from "@/lib/costing";
import { date, todayIso, money, num, packLabel, unitMoney } from "@/lib/format";
import { recipeUnitsPerPack } from "@/lib/costing";
import { ingredientInput } from "@/lib/prices";

export default async function IngredientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaurant?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ing = await db.ingredient.findUnique({
    where: { id },
    include: {
      prices: {
        orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
        include: { restaurant: true, supplier: true },
      },
      usedIn: { include: { menuItem: true, prepItem: true } },
    },
  });
  if (!ing) notFound();
  const [restaurants, suppliers] = await Promise.all([
    activeRestaurants(),
    db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  // Group history by restaurant (already sorted newest first).
  const byRestaurant = new Map<string, typeof ing.prices>();
  for (const p of ing.prices) {
    const list = byRestaurant.get(p.restaurantId) ?? [];
    list.push(p);
    byRestaurant.set(p.restaurantId, list);
  }
  const perPack = recipeUnitsPerPack(ingredientInput(ing));

  return (
    <>
      <PageHeader
        title={ing.name}
        subtitle={
          <>
            {ing.category ?? "Uncategorised"} · {packLabel(ing)} = {num(perPack, 4)} {ing.recipeUnit} · yield {num(Number(ing.yieldPct))}%{Number(ing.density) !== 1 && ` · ${num(Number(ing.density), 4)} g/ml`}{ing.pieceQty != null && ` · 1 pcs = ${num(Number(ing.pieceQty), 4)} ${ing.pieceUnit}`}
            {!ing.active && " · inactive"}
          </>
        }
        actions={<Link href={`/ingredients/${ing.id}/edit`} className="btn-secondary">Edit ingredient</Link>}
      />

      <section className="card mb-6">
        <h2 className="mb-3 h2">Current price by restaurant</h2>
        <div className="overflow-x-auto">
          <table className="table table-stack">
            <thead><tr><th>Restaurant</th><th className="num">Price per {ing.purchaseUnit}</th><th className="num">Per {ing.recipeUnit}</th><th className="num">Per usable {ing.recipeUnit}</th><th className="num">Change</th><th>Since</th><th>Supplier</th></tr></thead>
            <tbody>
              {restaurants.map((r) => {
                const hist = byRestaurant.get(r.id) ?? [];
                const latest = hist[0];
                const c = latest ? costFor(Number(latest.price), ing) : null;
                return (
                  <tr key={r.id}>
                    <td className="font-medium">{r.name}</td>
                    <td data-label="Price" className="num">{latest ? money(Number(latest.price), r.currency) : <span className="text-amber-700">No price</span>}</td>
                    <td className="stack-hide num">{c ? unitMoney(c.costPerRecipeUnit, r.currency) : "—"}</td>
                    <td data-label="Usable cost" className="num">{c ? unitMoney(c.effectiveCostPerRecipeUnit, r.currency) : "—"}</td>
                    <td data-label="Change" className="num"><Change pct={latest && hist[1] ? pctChange(Number(latest.price), Number(hist[1].price)) : null} /></td>
                    <td data-label="Since">{latest ? date(latest.effectiveDate) : "—"}</td>
                    <td data-label="Supplier">{latest?.supplier?.name ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {restaurants.length > 0 && (
        <section className="card mb-6">
          <h2 className="mb-3 h2">Enter a new price</h2>
          <PriceForm
            ingredientId={ing.id}
            purchaseUnit={ing.purchaseUnit}
            restaurants={restaurants.map((r) => ({ id: r.id, name: r.name, currency: r.currency }))}
            suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
            defaultRestaurantId={sp.restaurant}
            today={todayIso()}
          />
        </section>
      )}

      <section className="card mb-6">
        <h2 className="mb-2 h2">Used in</h2>
        {ing.usedIn.length === 0 ? (
          <p className="text-sm text-stone-500">Not used in any recipe yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2 text-sm">
            {[...new Map(ing.usedIn.map((u) => [u.menuItemId ?? u.prepItemId, u])).values()].map((u) =>
              u.menuItem ? (
                <Link key={u.id} href={`/menu/${u.menuItem.id}`} className="rounded border border-stone-200 px-2 py-1 hover:border-emerald-400">{u.menuItem.name}</Link>
              ) : (
                <Link key={u.id} href={`/prep-items/${u.prepItem!.id}`} className="rounded border border-violet-200 px-2 py-1 text-stone-700 hover:border-violet-400">{u.prepItem!.name} (prep)</Link>
              ),
            )}
          </div>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="mb-3 h2">Price history</h2>
        <table className="table table-stack">
          <thead><tr><th>Date</th><th>Restaurant</th><th className="num">Price</th><th className="num">Change</th><th>Supplier</th><th>Source</th><th>Note</th><th></th></tr></thead>
          <tbody>
            {ing.prices.map((p) => {
              const hist = byRestaurant.get(p.restaurantId)!;
              const prev = hist[hist.indexOf(p) + 1];
              return (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{date(p.effectiveDate)}</td>
                  <td data-label="Restaurant">{p.restaurant.name}</td>
                  <td data-label="Price" className="num">{money(Number(p.price), p.restaurant.currency)}</td>
                  <td data-label="Change" className="num"><Change pct={prev ? pctChange(Number(p.price), Number(prev.price)) : null} /></td>
                  <td data-label="Supplier">{p.supplier?.name ?? "—"}</td>
                  <td className="stack-hide text-stone-500">{p.source}</td>
                  <td data-label="Note" className="text-stone-500">{p.notes ?? ""}</td>
                  <td className="text-right"><DeletePriceButton id={p.id} /></td>
                </tr>
              );
            })}
            {ing.prices.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-stone-500">No prices yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
