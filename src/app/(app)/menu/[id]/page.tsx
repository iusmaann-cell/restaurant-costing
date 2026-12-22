import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { CostCell } from "@/components/CostCell";
import { editorData, lineKey } from "@/lib/recipe-pages";
import { menuCategories } from "@/lib/queries";
import { loadCosting, toCostLines } from "@/lib/recipe-data";
import { MenuPriceHistory } from "@/components/MenuPriceHistory";
import { PackagingEditor } from "@/components/PackagingEditor";
import { currentMenuPrices, settingsOf } from "@/lib/pricing-data";
import { activeChannels } from "@/lib/channel-data";
import { channelEconomics } from "@/lib/channels";
import { optionCosts } from "@/lib/modifier-data";
import { targetFor } from "@/lib/pricing";
import { todayIso, money, num } from "@/lib/format";

export default async function MenuItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaurant?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const item = await db.menuItem.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: "asc" } },
      packaging: { orderBy: { sortOrder: "asc" } },
      restaurants: { include: { restaurant: true } },
      modifierGroups: {
        include: { group: { include: { options: { orderBy: { sortOrder: "asc" }, include: { lines: true } }, menuItems: { include: { menuItem: { select: { id: true, name: true } } } } } } },
      },
      usedIn: { include: { menuItem: { select: { id: true, name: true } } } },
    },
  });
  if (!item) notFound();
  const d = await editorData(sp.restaurant);
  const costLines = toCostLines(item.lines);
  // Cost of this item at every restaurant that sells it.
  const perRestaurant = await Promise.all(
    item.restaurants
      .filter((r) => r.restaurant.active)
      .map(async ({ restaurant }) => ({ restaurant, result: (await loadCosting(restaurant.id)).coster.costLines(costLines) })),
  );
  // Extra views at the selected restaurant: combo value, channels and choices.
  const sel = d.selected;
  const here = sel ? await loadCosting(sel.id) : null;
  const [prices, channels] = sel ? await Promise.all([currentMenuPrices(sel.id), activeChannels()]) : [new Map(), []];
  const result = here ? here.coster.costLines(costLines) : null;
  const cost = result?.total ?? 0;
  const packCost = here && item.packaging.length ? here.coster.costLines(toCostLines(item.packaging)).total : 0;
  const myPrice = prices.get(item.id)?.price ?? null;
  const comboParts = item.lines
    .filter((l) => l.componentMenuItemId)
    .map((l) => {
      const p = prices.get(l.componentMenuItemId!)?.price ?? null;
      const name = here?.menus.find((m) => m.id === l.componentMenuItemId)?.name ?? "?";
      return { name, qty: Number(l.quantity), price: p };
    });
  const separately = comboParts.reduce((s, c) => s + (c.price ?? 0) * c.qty, 0);
  const comboMissing = comboParts.filter((c) => c.price == null).map((c) => c.name);
  // Extras that are ingredients or prep items (e.g. a can of drink) have no menu price of their own.
  const comboExtras = comboParts.length ? item.lines.filter((l) => !l.componentMenuItemId).map((l) => here?.coster.component({ ingredientId: l.ingredientId, prepId: l.componentPrepId }).name ?? "?") : [];
  const cur = sel?.currency ?? "PKR";
  const catTarget = sel && item.category ? await db.categoryTarget.findUnique({ where: { restaurantId_category: { restaurantId: sel.id, category: item.category } } }) : null;
  const soldHere = sel != null && item.restaurants.some((r) => r.restaurantId === sel.id);
  const soldAt = item.restaurants.filter((r) => r.restaurant.active).map((r) => r.restaurant.name);

  return (
    <>
      <PageHeader
        title={item.name}
        back={{ href: "/menu", label: "Dishes and deals" }}
        subtitle={`${item.category ?? (item.kind === "combo" ? "Deal" : "Dish")}. ${soldAt.length ? `Sold at ${soldAt.join(", ")}` : "Not sold at any restaurant yet"}.`}
      />
      <RecipeEditor
        kind="menu"
        initial={{
          id: item.id, name: item.name, code: item.code ?? "", category: item.category ?? "", notes: item.description ?? "", active: item.active,
          restaurantIds: item.restaurants.map((r) => r.restaurantId),
          targetFoodCostPct: item.targetFoodCostPct == null ? "" : String(Number(item.targetFoodCostPct)),
          menuKind: item.kind === "combo" ? "combo" : "item",
          modifierGroupIds: item.modifierGroups.map((g) => g.groupId),
          lines: item.lines.map((l) => ({ componentKey: lineKey(l), quantity: Number(l.quantity), unit: l.unit, notes: l.notes })),
        }}
        options={d.options}
        categories={await menuCategories()}
        restaurants={d.restaurants}
        modifierGroups={d.modifierGroups}
        costContext={d.costContext}
        pricePanel={sel && soldHere ? {
          itemId: item.id, name: item.name, restaurantId: sel.id, restaurantName: sel.name, today: todayIso(),
          price: myPrice, settings: settingsOf(sel), savedCost: cost, savedCostComplete: !!result?.complete && item.lines.length > 0,
          target: targetFor(
            { targetFoodCostPct: item.targetFoodCostPct == null ? null : Number(item.targetFoodCostPct), category: item.category },
            new Map(catTarget ? [[catTarget.category, Number(catTarget.targetFoodCostPct)]] : []),
            Number(sel.targetFoodCostPct),
          ),
        } : undefined}
      >
        {sel && myPrice != null && channels.length > 0 && (
          <section>
            <h2 className="h2 mb-3">What you keep on each channel</h2>
            <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
              <table className="table">
                <thead><tr><th>Channel</th><th className="num">Price</th><th className="num">Fees, pack</th><th className="num">Keep</th></tr></thead>
                <tbody>
                  {channels.map((c) => {
                    const r = channelEconomics(myPrice, cost, packCost, c, settingsOf(sel));
                    return (
                      <tr key={c.id}>
                        <td className="font-semibold">{c.name}</td>
                        <td className="num">{num(r.price, 0)}</td>
                        <td className="num">{num(r.commission + r.packagingCost, 0)}</td>
                        <td className={`num font-bold ${r.margin < 0 ? "text-red-700" : ""}`}>{num(r.margin, 0)}<div className="text-[13px] font-normal text-stone-500">{r.marginPct == null ? "" : `${num(r.marginPct, 1)}%`}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </RecipeEditor>
      {item.usedIn.length > 0 && (
        <p className="hint mt-3">Part of: {[...new Set(item.usedIn.flatMap((l) => (l.menuItem ? [l.menuItem.name] : [])))].join(", ")}</p>
      )}
      {sel && comboParts.length > 0 && (
        <section className="card mt-6">
          <h2 className="h2">Deal value at {sel.name}</h2>
          <table className="table mt-2">
            <tbody>
              {comboParts.map((c, i) => (
                <tr key={i}><td>{c.qty} × {c.name}</td><td className="num">{c.price == null ? <span className="text-amber-700">no price</span> : money(c.price * c.qty, cur)}</td></tr>
              ))}
              <tr className="font-medium"><td>Menu items bought separately</td><td className="num">{money(separately, cur)}</td></tr>
              <tr className="font-medium">
                <td>Deal price</td>
                <td className="num">{myPrice == null ? <span className="text-stone-500">not priced yet</span> : money(myPrice, cur)}</td>
              </tr>
              {myPrice != null && separately > 0 && (
                <tr>
                  <td>{separately >= myPrice ? "Customer saves" : "Deal costs more than the menu items alone by"}</td>
                  <td className="num">{money(Math.abs(separately - myPrice), cur)} ({num((Math.abs(separately - myPrice) / separately) * 100, 1)}%)</td>
                </tr>
              )}
            </tbody>
          </table>
          {comboExtras.length > 0 && <p className="hint mt-2">Also in the deal, not sold separately: {comboExtras.join(", ")}.</p>}
          {comboMissing.length > 0 && <p className="hint mt-2 text-amber-700">Save menu prices for {comboMissing.join(", ")} to see the full saving.</p>}
        </section>
      )}
      {sel && (
        <PackagingEditor
          key={`pack-${item.packaging.map((l) => l.id).join(",")}`}
          menuItemId={item.id}
          options={d.options}
          currency={cur}
          initial={item.packaging.map((l) => ({ componentKey: lineKey(l), quantity: Number(l.quantity), unit: l.unit, notes: l.notes }))}
        />
      )}
      {sel && here && item.modifierGroups.length > 0 && (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="h2">Choices at {sel.name}</h2>
          <table className="table mt-2">
            <thead><tr><th>Choice</th><th className="num">Price change</th><th className="num">Extra cost</th><th className="num">Margin</th></tr></thead>
            <tbody>
              {item.modifierGroups.flatMap(({ group }) =>
                optionCosts(group, here.coster).map((o) => (
                  <tr key={o.id}>
                    <td><span className="text-stone-500">{group.name}:</span> {o.name}</td>
                    <td className="num">{o.priceDelta ? money(o.priceDelta, cur) : "free"}</td>
                    <td className="num">{money(o.cost, cur)}</td>
                    <td className={`num ${o.priceDelta - o.cost < 0 ? "text-red-700" : ""}`}>{money(o.priceDelta - o.cost, cur)}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </section>
      )}
      <MenuPriceHistory menuItemId={item.id} currentCosts={new Map(perRestaurant.map((x) => [x.restaurant.id, x.result.total]))} />
      {perRestaurant.length > 1 && (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="mb-2 h2">Cost by restaurant</h2>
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
