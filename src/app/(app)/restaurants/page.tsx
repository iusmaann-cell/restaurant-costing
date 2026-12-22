import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { num } from "@/lib/format";

export default async function RestaurantsPage() {
  const restaurants = await db.restaurant.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { prices: true } } },
  });
  return (
    <>
      <PageHeader title="Restaurants" subtitle="Each restaurant keeps its own ingredient prices." actions={<Link href="/restaurants/new" className="btn">Add restaurant</Link>} />
      <div className="card overflow-x-auto p-0">
        <table className="table table-stack">
          <thead>
            <tr><th>Name</th><th>Code</th><th>City</th><th>Currency</th><th className="num">GST %</th><th className="num">Target food cost %</th><th className="num">Price entries</th><th></th></tr>
          </thead>
          <tbody>
            {restaurants.map((r) => (
              <tr key={r.id} className={r.active ? "" : "text-stone-400"}>
                <td className="font-medium">{r.name}{!r.active && " (inactive)"}</td>
                <td data-label="Code">{r.code ?? "—"}</td>
                <td data-label="City">{r.city ?? "—"}</td>
                <td className="stack-hide">{r.currency}</td>
                <td data-label="GST %" className="num">{num(Number(r.gstPercent))}</td>
                <td data-label="Target food cost %" className="num">{num(Number(r.targetFoodCostPct))}</td>
                <td className="stack-hide num">{r._count.prices}</td>
                <td className="text-right whitespace-nowrap">
                  <Link href={`/prices?restaurant=${r.id}`} className="link mr-3">Prices</Link>
                  <Link href={`/restaurants/${r.id}`} className="link">Edit</Link>
                </td>
              </tr>
            ))}
            {restaurants.length === 0 && (
              <tr><td colSpan={8} className="py-8 text-center text-stone-500">No restaurants yet. Add your first one.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
