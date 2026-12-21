import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Change } from "@/components/Change";
import { pctChange } from "@/lib/costing";
import { date, money } from "@/lib/format";

export default async function Dashboard() {
  const [menuCount, prepCount] = await Promise.all([db.menuItem.count({ where: { active: true } }), db.prepItem.count({ where: { active: true } })]);
  const [restaurantCount, ingredientCount, supplierCount, recent, restaurants] = await Promise.all([
    db.restaurant.count({ where: { active: true } }),
    db.ingredient.count({ where: { active: true } }),
    db.supplier.count({ where: { active: true } }),
    db.ingredientPrice.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 15,
      include: { ingredient: true, restaurant: true },
    }),
    db.restaurant.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  // How many active ingredients still have no price, per restaurant.
  const pricedCounts = await db.ingredientPrice.groupBy({
    by: ["restaurantId", "ingredientId"],
    where: { ingredient: { active: true } },
  });
  const pricedByRestaurant = new Map<string, number>();
  pricedCounts.forEach((p) => pricedByRestaurant.set(p.restaurantId, (pricedByRestaurant.get(p.restaurantId) ?? 0) + 1));

  // Previous price for each recent entry, to show the change.
  const prevs = await Promise.all(
    recent.map((p) =>
      db.ingredientPrice.findFirst({
        where: {
          restaurantId: p.restaurantId,
          ingredientId: p.ingredientId,
          OR: [{ effectiveDate: { lt: p.effectiveDate } }, { effectiveDate: p.effectiveDate, createdAt: { lt: p.createdAt } }],
        },
        orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
      }),
    ),
  );

  const empty = restaurantCount === 0 || ingredientCount === 0 || menuCount === 0;
  return (
    <>
      <PageHeader title="Dashboard" />
      {empty && (
        <div className="card mb-6 space-y-2 border-emerald-200 bg-emerald-50">
          <h2 className="font-semibold">Getting started</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li className={restaurantCount ? "text-stone-400 line-through" : ""}><Link href="/restaurants/new" className="link">Add your restaurants</Link></li>
            <li className={ingredientCount ? "text-stone-400 line-through" : ""}>Add ingredients one by one or with the <Link href="/import" className="link">ingredients Excel template</Link></li>
            <li>Enter prices on <Link href="/prices" className="link">Price entry</Link> or upload the prices template</li>
            <li className={menuCount ? "text-stone-400 line-through" : ""}>Add <Link href="/prep-items" className="link">prep items</Link> and <Link href="/menu" className="link">menu items</Link> with their recipes, or upload the <Link href="/import?kind=recipes" className="link">recipes template</Link></li>
          </ol>
        </div>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Menu items" value={menuCount} href="/menu" />
        <Stat label="Prep items" value={prepCount} href="/prep-items" />
        <Stat label="Restaurants" value={restaurantCount} href="/restaurants" />
        <Stat label="Ingredients" value={ingredientCount} href="/ingredients" />
        <Stat label="Suppliers" value={supplierCount} href="/suppliers" />
      </div>
      {restaurants.length > 0 && ingredientCount > 0 && (
        <section className="card mb-6">
          <h2 className="mb-3 font-semibold">Price coverage</h2>
          <div className="space-y-2">
            {restaurants.map((r) => {
              const priced = pricedByRestaurant.get(r.id) ?? 0;
              const pct = Math.round((priced / ingredientCount) * 100);
              return (
                <div key={r.id} className="flex items-center gap-3 text-sm">
                  <span className="w-48 truncate">{r.name}</span>
                  <div className="h-2 flex-1 rounded bg-stone-100"><div className="h-2 rounded bg-emerald-600" style={{ width: `${pct}%` }} /></div>
                  <span className="w-40 text-right text-stone-600">{priced} of {ingredientCount} priced</span>
                  {priced < ingredientCount ? <Link href={`/prices?restaurant=${r.id}`} className="link w-20 text-right">Add prices</Link> : <span className="w-20" />}
                </div>
              );
            })}
          </div>
        </section>
      )}
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">Latest price entries</h2>
        <table className="table">
          <thead><tr><th>Ingredient</th><th>Restaurant</th><th className="num">Price</th><th className="num">Change</th><th>Effective</th></tr></thead>
          <tbody>
            {recent.map((p, idx) => (
              <tr key={p.id}>
                <td><Link className="link" href={`/ingredients/${p.ingredientId}`}>{p.ingredient.name}</Link></td>
                <td>{p.restaurant.name}</td>
                <td className="num">{money(Number(p.price), p.restaurant.currency)}</td>
                <td className="num"><Change pct={prevs[idx] ? pctChange(Number(p.price), Number(prevs[idx]!.price)) : null} /></td>
                <td>{date(p.effectiveDate)}</td>
              </tr>
            ))}
            {recent.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-stone-500">No prices entered yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="card block hover:border-emerald-300">
      <div className="text-sm text-stone-500">{label}</div>
      <div className="mt-1 text-3xl font-semibold">{value}</div>
    </Link>
  );
}
