import { Suspense } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { CostCell } from "@/components/CostCell";
import { editorData, lineKey } from "@/lib/recipe-pages";
import { menuCategories } from "@/lib/queries";
import { loadCosting } from "@/lib/recipe-data";
import { MenuPriceHistory } from "@/components/MenuPriceHistory";

export default async function MenuItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaurant?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const item = await db.menuItem.findUnique({
    where: { id },
    include: { lines: { orderBy: { sortOrder: "asc" } }, restaurants: { include: { restaurant: true } } },
  });
  if (!item) notFound();
  const d = await editorData(sp.restaurant);
  const costLines = item.lines.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, quantity: Number(l.quantity), unit: l.unit }));
  // Cost of this item at every restaurant that sells it.
  const perRestaurant = await Promise.all(
    item.restaurants
      .filter((r) => r.restaurant.active)
      .map(async ({ restaurant }) => ({ restaurant, result: (await loadCosting(restaurant.id)).coster.costLines(costLines) })),
  );
  return (
    <>
      <PageHeader
        title={item.name}
        subtitle="Menu item"
        actions={d.restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={d.restaurants} selectedId={d.selected?.id} /></Suspense>}
      />
      <RecipeEditor
        key={item.updatedAt.toISOString()}
        kind="menu"
        initial={{
          id: item.id, name: item.name, code: item.code ?? "", category: item.category ?? "", notes: item.description ?? "", active: item.active,
          restaurantIds: item.restaurants.map((r) => r.restaurantId),
          targetFoodCostPct: item.targetFoodCostPct == null ? "" : String(Number(item.targetFoodCostPct)),
          lines: item.lines.map((l) => ({ componentKey: lineKey(l), quantity: Number(l.quantity), unit: l.unit, notes: l.notes })),
        }}
        options={d.options}
        categories={await menuCategories()}
        restaurants={d.restaurants}
        costContext={d.costContext}
      />
      <MenuPriceHistory menuItemId={item.id} currentCosts={new Map(perRestaurant.map((x) => [x.restaurant.id, x.result.total]))} />
      {perRestaurant.length > 1 && (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="mb-2 font-semibold">Cost by restaurant</h2>
          <table className="table">
            <thead><tr><th>Restaurant</th><th className="num">Cost per serving</th></tr></thead>
            <tbody>
              {perRestaurant.map(({ restaurant, result }) => (
                <tr key={restaurant.id}><td>{restaurant.name}</td><td className="num"><CostCell total={result.total} missing={result.missing} errors={result.errors} currency={restaurant.currency} /></td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
