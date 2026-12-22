import Link from "next/link";
import { db } from "@/lib/db";
import { date, money } from "@/lib/format";
import { DeleteMenuPriceButton } from "./DeleteMenuPriceButton";

/** Price decisions for one menu item, grouped by restaurant, newest first. */
export async function MenuPriceHistory({ menuItemId, currentCosts }: { menuItemId: string; currentCosts: Map<string, number> }) {
  const prices = await db.menuPrice.findMany({
    where: { menuItemId },
    include: { restaurant: true },
    orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
  });
  return (
    <section className="card mt-6 overflow-x-auto">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="h2">Price history</h2>
        <Link href="/pricing" className="link text-sm">Set prices</Link>
      </div>
      {prices.length === 0 ? (
        <p className="text-sm text-stone-500">No price set yet. Set it on the Menu prices screen.</p>
      ) : (
        <table className="table table-stack">
          <thead>
            <tr><th>Date</th><th>Restaurant</th><th className="num">Menu price</th><th className="num">Cost then</th><th className="num">Food cost then</th><th className="num">Cost now</th><th>Note</th><th></th></tr>
          </thead>
          <tbody>
            {prices.map((p, i) => {
              const latest = prices.findIndex((x) => x.restaurantId === p.restaurantId) === i;
              const now = currentCosts.get(p.restaurantId);
              return (
                <tr key={p.id} className={latest ? "" : "text-stone-500"}>
                  <td className="whitespace-nowrap">{date(p.effectiveDate)}{latest && <span className="ml-2 rounded bg-emerald-100 px-1 text-xs text-emerald-800">current</span>}</td>
                  <td data-label="Restaurant">{p.restaurant.name}</td>
                  <td data-label="Menu price" className="num">{money(Number(p.price), p.restaurant.currency, 0)}</td>
                  <td data-label="Cost then" className="num">{money(Number(p.cost), p.restaurant.currency)}{!p.costComplete && <span className="ml-1 text-xs text-amber-700">incomplete</span>}</td>
                  <td data-label="Food cost then" className="num">{p.foodCostPct == null ? "—" : `${Number(p.foodCostPct).toFixed(1)}%`} <span className="text-xs text-stone-400">/ {Number(p.targetPct)}%</span></td>
                  <td data-label="Cost now" className="num">{latest && now != null ? money(now, p.restaurant.currency) : ""}</td>
                  <td data-label="Note" className="text-stone-500">{p.note ?? ""}</td>
                  <td className="text-right whitespace-nowrap">
                    <Link className="link mr-3 text-sm" href={`/menu/${menuItemId}/prices/${p.id}`}>Cost snapshot</Link>
                    <DeleteMenuPriceButton id={p.id} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
