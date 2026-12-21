import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { CostCell } from "@/components/CostCell";
import { loadCosting, toCostLines } from "@/lib/recipe-data";
import { menuCategories, pickRestaurant } from "@/lib/queries";
import { currentMenuPrices } from "@/lib/pricing-data";
import { foodCostPct, netPrice } from "@/lib/pricing";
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
      include: { lines: { orderBy: { sortOrder: "asc" } }, _count: { select: { restaurants: true } } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    menuCategories(),
  ]);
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
        title="Menu items"
        subtitle={`${items.length} items${selected ? ` ${sp.all ? "in total" : `sold at ${selected.name}`}` : ""}${incomplete ? `, ${incomplete} with incomplete cost` : ""}`}
        actions={
          <>
            {selected && <a href={`/api/export/menu-costs?restaurant=${selected.id}`} className="btn-secondary">Export costs</a>}
            <Link href="/import?kind=recipes" className="btn-secondary">Bulk upload</Link>
            <Link href="/menu/new?kind=combo" className="btn-secondary">Add combo / deal</Link>
            <Link href="/menu/new" className="btn">Add menu item</Link>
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
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="all" value="1" defaultChecked={!!sp.all} /> Include items not sold here</label>
        <button className="btn-secondary">Filter</button>
        {restaurants.length > 0 && (
          <div className="ml-auto flex items-center gap-2 text-sm">Costs at <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected?.id} /></Suspense></div>
        )}
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Menu item</th><th>Category</th><th className="num">Lines</th><th className="num">Restaurants</th><th className="num">Cost per serving</th><th className="num">Menu price</th><th className="num">Food cost</th><th>Biggest cost</th></tr></thead>
          <tbody>
            {rows.map(({ m, r }) => {
              const top = [...r.lines].filter((l) => l.cost != null).sort((a, b) => b.cost! - a.cost!)[0];
              return (
                <tr key={m.id} className={m.active ? "" : "text-stone-400"}>
                  <td><Link href={`/menu/${m.id}${selected ? `?restaurant=${selected.id}` : ""}`} className="link font-medium">{m.name}</Link>{m.code && <span className="ml-2 text-xs text-stone-400">{m.code}</span>}{m.kind === "combo" && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs text-sky-700">deal</span>}</td>
                  <td>{m.category ?? "—"}</td>
                  <td className="num">{m.lines.length || <span className="text-amber-700">no recipe</span>}</td>
                  <td className="num">{m._count.restaurants}</td>
                  <td className="num">{m.lines.length ? <CostCell total={r.total} missing={r.missing} errors={r.errors} currency={cur} /> : "—"}</td>
                  <td className="num">{menuPrices.get(m.id) ? money(menuPrices.get(m.id)!.price, cur, 0) : "—"}</td>
                  <td className="num">{(() => {
                    const p = menuPrices.get(m.id);
                    const fc = p ? foodCostPct(r.total, netPrice(p.price, { gstPercent: p.gstPercent, includesGst: p.includesGst })) : null;
                    return fc == null ? "—" : `${fc.toFixed(1)}%`;
                  })()}</td>
                  <td className="text-stone-600">{top && r.total > 0 ? `${top.name} (${Math.round((top.cost! / r.total) * 100)}%)` : ""}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-stone-500">No menu items yet. Add one or use bulk upload.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
