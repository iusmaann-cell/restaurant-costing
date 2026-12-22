import Link from "next/link";
import { db } from "@/lib/db";
import { pickRestaurant } from "@/lib/queries";
import { PageHeader } from "@/components/PageHeader";
import { FoodCost, FoodCostBar, isOver } from "@/components/FoodCostBar";
import { Change } from "@/components/Change";
import { currentPrices } from "@/lib/prices";
import { date, money, num } from "@/lib/format";
import { loadPricing, type PricingRow } from "@/lib/pricing-data";
import { netPrice } from "@/lib/pricing";
import { toCostLines } from "@/lib/recipe-data";

const MOVED_DAYS = 60;
const dishes = (n: number) => `${n} dish${n === 1 ? "" : "es"}`;

/** Total food cost over total price without GST, one of each priced dish. */
function menuFoodCost(rows: PricingRow[]): number | null {
  const priced = rows.filter((r) => r.current && r.hasRecipe);
  const net = priced.reduce((s, r) => s + netPrice(r.current!.price, r.current!), 0);
  return net > 0 ? (priced.reduce((s, r) => s + r.cost, 0) / net) * 100 : null;
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const { restaurants, selected } = await pickRestaurant((await searchParams).restaurant);
  const [ingredients, menuCount] = await Promise.all([
    db.ingredient.findMany({ where: { active: true }, select: { id: true, name: true } }),
    db.menuItem.count({ where: { active: true } }),
  ]);
  if (!selected || ingredients.length === 0 || menuCount === 0)
    return <GettingStarted hasRestaurant={!!selected} hasIngredients={ingredients.length > 0} hasMenu={menuCount > 0} />;

  const all = await Promise.all(restaurants.map(async (r) => ({ r, p: await loadPricing(r), prices: await currentPrices(r.id) })));
  const here = all.find((x) => x.r.id === selected.id)!;
  const { rows, items, coster } = here.p;
  const cur = selected.currency;
  const target = Number(selected.targetFoodCostPct);
  const over = rows
    .filter((r) => isOver(r.current?.foodCostPctNow, r.target))
    .sort((a, b) => b.current!.foodCostPctNow! - b.target - (a.current!.foodCostPctNow! - a.target));
  const unpriced = rows.filter((r) => !r.current).length;
  const priced = rows.length - unpriced;
  const avg = menuFoodCost(rows);

  // Ingredient prices that changed lately, with how many dishes here use them.
  const names = new Map(ingredients.map((i) => [i.id, i.name]));
  const used = new Map<string, number>();
  for (const m of items) for (const id of coster.ingredientsUsed(toCostLines(m.lines)).keys()) used.set(id, (used.get(id) ?? 0) + 1);
  const since = new Date(Date.now() - MOVED_DAYS * 86400_000);
  const moves = [...here.prices.values()]
    .filter((p) => p.changePct != null && Math.abs(p.changePct) >= 0.05 && p.effectiveDate >= since && names.has(p.ingredientId))
    .map((p) => ({ ...p, name: names.get(p.ingredientId)!, dishes: used.get(p.ingredientId) ?? 0 }))
    .sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!))
    .slice(0, 4);
  const jump = moves.find((m) => m.changePct! > 0 && m.dishes > 0);

  const title = over.length ? `${dishes(over.length)} need${over.length === 1 ? "s" : ""} a new price` : priced === 0 ? "Set your first menu prices" : "Every priced dish is on target";
  return (
    <>
      <PageHeader
        title={title}
        subtitle={jump && `${jump.name} went up ${num(jump.changePct, 0)}% on ${date(jump.effectiveDate)}. It is used in ${dishes(jump.dishes)}.`}
        actions={<Link href="/pricing" className="btn">{over.length ? "Review prices" : "Menu prices"}</Link>}
      />

      {avg != null && (
        <section aria-label="Food cost across the menu" className="mb-7 flex flex-col gap-x-10 gap-y-3 md:flex-row md:items-center md:rounded-xl md:border md:border-stone-200 md:bg-white md:p-6">
          <div className="flex items-baseline justify-between md:block">
            <div className="text-[15px] text-stone-500">Food cost across the menu</div>
            <div className={`text-3xl leading-tight font-extrabold tracking-tight tabular-nums md:text-[52px] ${isOver(avg, target) ? "text-red-700" : ""}`}>{avg.toFixed(1)}%</div>
          </div>
          <div className="flex-1">
            <FoodCostBar value={avg} target={target} height={18} />
            <div className="relative mt-2.5 h-5 text-[13px] text-stone-500">
              <span>0%</span>
              <span className="absolute left-[60%] -translate-x-1/2 font-semibold whitespace-nowrap text-ink">Target {num(target, 1)}%</span>
              <span className="absolute right-0">{num(target / 0.6, 0)}%</span>
            </div>
          </div>
        </section>
      )}

      <div className="mb-7 grid items-start gap-7 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="h2">Above target</h2>
            {unpriced > 0 && <Link href="/pricing" className="link text-[15px] font-semibold">{dishes(unpriced)} with no price yet</Link>}
          </div>
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            {over.length === 0 ? (
              <p className="p-5 text-stone-500">{priced ? "Nothing is above target right now." : "Set menu prices to see which dishes cost too much."}</p>
            ) : (
              <>
              <ul className="md:hidden">
                {over.slice(0, 6).map((r) => (
                  <li key={r.id} className="border-t border-stone-200 first:border-t-0">
                    <Link href={`/menu/${r.id}`} className="flex flex-col gap-2.5 px-4 py-3.5">
                      <span className="flex justify-between gap-3 font-semibold"><span>{r.name}</span><span className="text-red-700 tabular-nums">{r.current!.foodCostPctNow!.toFixed(1)}%</span></span>
                      <FoodCostBar value={r.current!.foodCostPctNow} target={r.target} height={8} />
                      <span className="flex justify-between gap-3 text-sm text-stone-500 tabular-nums"><span>Now {money(r.current!.price, cur, 0)}</span><span>Suggested <strong className="text-ink">{r.suggested ? money(r.suggested, cur, 0) : "—"}</strong></span></span>
                    </Link>
                  </li>
                ))}
              </ul>
              <table className="table max-md:hidden">
                <thead><tr><th>Dish</th><th className="num">Price</th><th>Food cost</th><th className="num">Suggested</th></tr></thead>
                <tbody>
                  {over.slice(0, 6).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/menu/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>
                        {Math.abs(r.current!.costChangePct ?? 0) >= 0.5 && <div className="text-[13px] font-normal text-stone-500">Cost {r.current!.costChangePct! > 0 ? "up" : "down"} {num(Math.abs(r.current!.costChangePct!), 0)}% since priced</div>}
                      </td>
                      <td className="num whitespace-nowrap">{money(r.current!.price, cur, 0)}</td>
                      <td><FoodCost value={r.current!.foodCostPctNow} target={r.target} /></td>
                      <td className="num whitespace-nowrap"><strong className="text-base">{r.suggested ? money(r.suggested, cur, 0) : "—"}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </>
            )}
          </div>
          {over.length > 6 && <Link href="/pricing" className="link mt-2 inline-flex min-h-11 items-center text-[15px] font-semibold">See all {over.length} on Menu prices</Link>}
        </section>

        <section>
          <h2 className="h2 mb-3">What moved</h2>
          {moves.length === 0 ? (
            <p className="border-y border-stone-200 py-4 text-stone-500">No ingredient price changed in the last {MOVED_DAYS} days.</p>
          ) : (
            <ul className="border-b border-stone-200">
              {moves.map((m) => (
                <li key={m.ingredientId} className="flex justify-between gap-4 border-t border-stone-200 py-3.5">
                  <div>
                    <Link href={`/ingredients/${m.ingredientId}`} className="font-semibold hover:underline">{m.name}</Link>
                    <div className="text-[13px] text-stone-500">{date(m.effectiveDate)}, {m.dishes ? `used in ${dishes(m.dishes)}` : "not used in a dish"}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold"><Change pct={m.changePct} /></div>
                    <div className="text-[13px] text-stone-500">{num(m.previousPrice)} to {num(m.price)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Link href="/prices" className="link mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold">Enter today&apos;s prices</Link>
        </section>
      </div>

      <section>
        <h2 className="h2 mb-3">Your restaurants</h2>
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <table className="table table-stack">
            <thead><tr><th>Restaurant</th><th className="w-1/2">Food cost across the menu</th><th className="num">Ingredients priced</th></tr></thead>
            <tbody>
              {all.map(({ r, p, prices }) => {
                const fc = menuFoodCost(p.rows);
                const t = Number(r.targetFoodCostPct);
                const n = ingredients.filter((i) => prices.has(i.id)).length;
                return (
                  <tr key={r.id}>
                    <td><Link href={`/?restaurant=${r.id}`} className="font-semibold hover:underline">{r.name}</Link></td>
                    <td data-label="Food cost">
                      {fc == null ? <span className="text-stone-500">No prices set</span> : (
                        <div className="flex w-full items-center gap-4 max-md:max-w-48">
                          <strong className={`w-14 tabular-nums ${isOver(fc, t) ? "text-red-700" : ""}`}>{fc.toFixed(1)}%</strong>
                          <FoodCostBar value={fc} target={t} />
                        </div>
                      )}
                    </td>
                    <td className="num" data-label="Ingredients priced">
                      {n < ingredients.length ? <Link href={`/prices?restaurant=${r.id}`} className="link">{n} of {ingredients.length}</Link> : `${n} of ${ingredients.length}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function GettingStarted({ hasRestaurant, hasIngredients, hasMenu }: { hasRestaurant: boolean; hasIngredients: boolean; hasMenu: boolean }) {
  const steps = [
    { done: hasRestaurant, href: "/restaurants/new", label: "Add your restaurants" },
    { done: hasIngredients, href: "/import", label: "Upload your ingredients from Excel" },
    { done: false, href: "/prices", label: "Enter ingredient prices" },
    { done: hasMenu, href: "/import?kind=recipes", label: "Upload prep items, dishes and recipes" },
  ];
  return (
    <>
      <PageHeader title="Set up your costing" subtitle="Four steps, in this order. You can also add ingredients and dishes one by one from their own screens." />
      <ol className="max-w-xl overflow-hidden rounded-xl border border-stone-200 bg-white">
        {steps.map((s, i) => (
          <li key={s.href} className="border-t border-stone-200 first:border-t-0">
            <Link href={s.href} className="flex min-h-14 items-center gap-4 px-5">
              <span className="font-bold tabular-nums">{i + 1}</span>
              <span className={s.done ? "text-stone-500" : "font-semibold text-emerald-700"}>{s.label}</span>
              {s.done && <span className="ml-auto text-sm text-stone-500">Done</span>}
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
