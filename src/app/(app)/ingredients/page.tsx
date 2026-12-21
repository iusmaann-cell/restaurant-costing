import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { Change } from "@/components/Change";
import { costFor, currentPrices } from "@/lib/prices";
import { ingredientCategories, pickRestaurant } from "@/lib/queries";
import { date, money, num, unitMoney } from "@/lib/format";

type SP = Promise<{ q?: string; category?: string; restaurant?: string; inactive?: string }>;

export default async function IngredientsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  const [ingredients, categories, prices] = await Promise.all([
    db.ingredient.findMany({
      where: {
        ...(sp.inactive ? {} : { active: true }),
        ...(sp.category ? { category: sp.category } : {}),
        ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    ingredientCategories(),
    selected ? currentPrices(selected.id) : Promise.resolve(new Map()),
  ]);
  const cur = selected?.currency ?? "PKR";
  const priced = ingredients.filter((i) => prices.has(i.id)).length;

  return (
    <>
      <PageHeader
        title="Ingredients"
        subtitle={`${ingredients.length} ingredients${selected ? `, ${priced} priced at ${selected.name}` : ""}`}
        actions={
          <>
            <a href={`/api/export${selected ? `?restaurant=${selected.id}` : ""}`} className="btn-secondary">Export to Excel</a>
            <Link href="/import" className="btn-secondary">Bulk upload</Link>
            <Link href="/ingredients/new" className="btn">Add ingredient</Link>
          </>
        }
      />
      <form className="mb-4 flex flex-wrap items-center gap-2">
        {selected && <input type="hidden" name="restaurant" value={selected.id} />}
        <input name="q" defaultValue={sp.q} placeholder="Search name or code" className="input w-56" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="inactive" value="1" defaultChecked={!!sp.inactive} /> Show inactive</label>
        <button className="btn-secondary">Filter</button>
        <div className="ml-auto flex items-center gap-2 text-sm">
          Prices for
          {restaurants.length > 0 ? (
            <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected?.id} /></Suspense>
          ) : (
            <Link href="/restaurants/new" className="link">add a restaurant first</Link>
          )}
        </div>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Ingredient</th><th>Category</th><th>Purchase unit</th><th className="num">Yield</th>
              <th className="num">Current price</th><th className="num">Cost / recipe unit</th><th className="num">After yield</th>
              <th className="num">Change</th><th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {ingredients.map((i) => {
              const p = prices.get(i.id);
              const c = costFor(p?.price, i);
              return (
                <tr key={i.id} className={i.active ? "" : "text-stone-400"}>
                  <td>
                    <Link href={`/ingredients/${i.id}${selected ? `?restaurant=${selected.id}` : ""}`} className="link font-medium">{i.name}</Link>
                    {i.code && <span className="ml-2 text-xs text-stone-400">{i.code}</span>}
                  </td>
                  <td>{i.category ?? "—"}</td>
                  <td className="whitespace-nowrap">{i.purchaseUnit} of {num(Number(i.packSize), 4)} {i.packUnit}</td>
                  <td className="num">{num(Number(i.yieldPct))}%</td>
                  <td className="num">{p ? money(p.price, cur) : <span className="text-amber-700">No price</span>}</td>
                  <td className="num whitespace-nowrap">{c ? `${unitMoney(c.costPerRecipeUnit, cur)} / ${i.recipeUnit}` : "—"}</td>
                  <td className="num whitespace-nowrap">{c ? `${unitMoney(c.effectiveCostPerRecipeUnit, cur)} / ${i.recipeUnit}` : "—"}</td>
                  <td className="num"><Change pct={p?.changePct} /></td>
                  <td className="whitespace-nowrap">{p ? date(p.effectiveDate) : "—"}</td>
                </tr>
              );
            })}
            {ingredients.length === 0 && (
              <tr><td colSpan={9} className="py-8 text-center text-stone-500">No ingredients found. Add one or use bulk upload.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
