import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { CostCell } from "@/components/CostCell";
import { loadCosting, toCostLines } from "@/lib/recipe-data";
import { menuCategories, pickRestaurant } from "@/lib/queries";
import { currentMenuPrices } from "@/lib/pricing-data";
import { foodCostPct, netPrice, targetFor } from "@/lib/pricing";
import { FoodCost } from "@/components/FoodCostBar";
import { money } from "@/lib/format";

type SP = Promise<{ restaurant?: string; q?: string; category?: string; all?: string }>;

export default async function MenuPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  const [{ coster }, items, categories] = await Promise.all([
    loadCosting(selected?.id ?? null),
    db.menuItem.findMany({
      where: {
        ...(sp.category ? { category: sp.category } : {}),
        ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
        ...(selected && !sp.all ? { restaurants: { some: { restaurantId: selected.id } } } : {}),
      },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    menuCategories(),
  ]);
  const catTargets = new Map(selected ? (await db.categoryTarget.findMany({ where: { restaurantId: selected.id } })).map((c) => [c.category, Number(c.targetFoodCostPct)]) : []);
  const cur = selected?.currency ?? "PKR";
  const menuPrices = selected ? await currentMenuPrices(selected.id) : new Map();
  const rows = items.map((m) => ({
    m,
    r: coster.costLines(toCostLines(m.lines)),
  }));
  const incomplete = rows.filter((x) => !x.r.complete || x.m.lines.length === 0).length;

  return (
    <>
      <PageHeader
        title="Dishes and deals"
        subtitle={`${items.length} dish${items.length === 1 ? "" : "es"}${selected ? ` ${sp.all ? "in total" : `sold at ${selected.name}`}` : ""}${incomplete ? `, ${incomplete} with incomplete cost` : ""}`}
        actions={
          <>
            {selected && <a href={`/api/export/menu-costs?restaurant=${selected.id}`} className="btn-secondary">Export costs</a>}
            <Link href="/import?kind=recipes" className="btn-secondary">Bulk upload</Link>
            <Link href="/menu/new?kind=combo" className="btn-secondary">Add deal</Link>
            <Link href="/menu/new" className="btn">Add dish</Link>
          </>
        }
      />
      <form className="mb-4 flex flex-wrap items-center gap-2">
        {selected && <input type="hidden" name="restaurant" value={selected.id} />}
        <input name="q" defaultValue={sp.q} placeholder="Search name or code" className="input md:w-56" />
        <select name="category" defaultValue={sp.category ?? ""} className="input max-md:min-w-44 max-md:flex-1 md:w-auto">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="all" value="1" defaultChecked={!!sp.all} /> Include dishes not sold here</label>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table table-stack">
          <thead><tr><th>Dish</th><th className="num">Cost per serving</th><th className="num">Price</th><th className="w-44">Food cost</th><th>Biggest cost</th></tr></thead>
          <tbody>
            {rows.map(({ m, r }) => {
              const top = [...r.lines].filter((l) => l.cost != null).sort((a, b) => b.cost! - a.cost!)[0];
              const p = menuPrices.get(m.id);
              const fc = p && m.lines.length ? foodCostPct(r.total, netPrice(p.price, { gstPercent: p.gstPercent, includesGst: p.includesGst })) : null;
              const target = targetFor({ targetFoodCostPct: m.targetFoodCostPct == null ? null : Number(m.targetFoodCostPct), category: m.category }, catTargets, Number(selected?.targetFoodCostPct ?? 30));
              return (
                <tr key={m.id} className={m.active ? "" : "text-stone-400"}>
                  <td>
                    <div>
                      <Link href={`/menu/${m.id}${selected ? `?restaurant=${selected.id}` : ""}`} className="font-semibold hover:underline">{m.name}</Link>
                      <div className="text-[13px] font-normal text-stone-500">{[m.category ?? "No category", m.kind === "combo" && "deal", m.code, !m.active && "inactive"].filter(Boolean).join(", ")}</div>
                    </div>
                  </td>
                  <td className="num" data-label="Cost per serving">{m.lines.length ? <CostCell total={r.total} missing={r.missing} errors={r.errors} currency={cur} /> : <span className="text-amber-700">No recipe</span>}</td>
                  <td className="num whitespace-nowrap" data-label="Price">{p ? money(p.price, cur, 0) : <span className="text-stone-500">Not set</span>}</td>
                  <td data-label="Food cost"><FoodCost value={fc} target={target} /></td>
                  <td className="text-stone-500 stack-hide">{top && r.total > 0 ? `${top.name}, ${Math.round((top.cost! / r.total) * 100)}%` : ""}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-stone-500">No dishes found. Add one or use bulk upload.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
