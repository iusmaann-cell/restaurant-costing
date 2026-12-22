import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { CostCell } from "@/components/CostCell";
import { loadCosting, toCostLines } from "@/lib/recipe-data";
import { pickRestaurant } from "@/lib/queries";
import { num, unitMoney } from "@/lib/format";
import { UNITS } from "@/lib/units";

export default async function PrepItemsPage({ searchParams }: { searchParams: Promise<{ restaurant?: string; q?: string }> }) {
  const sp = await searchParams;
  const { selected } = await pickRestaurant(sp.restaurant);
  const { coster, preps } = await loadCosting(selected?.id ?? null);
  const cur = selected?.currency ?? "PKR";
  const q = sp.q?.toLowerCase();
  const list = preps.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category ?? "").toLowerCase().includes(q));
  return (
    <>
      <PageHeader
        title="Prep items"
        subtitle="Sub-recipes made in batches, such as gravies, sauces, dough and marinades. Use them inside menu items or other prep items."
        actions={
          <>
            <Link href="/import?kind=recipes" className="btn-secondary">Bulk upload</Link>
            <Link href="/prep-items/new" className="btn">Add prep item</Link>
          </>
        }
      />
      <form className="mb-4 flex flex-wrap items-center gap-2">
        {selected && <input type="hidden" name="restaurant" value={selected.id} />}
        <input name="q" defaultValue={sp.q} placeholder="Search" className="input flex-1 md:w-56 md:flex-none" />
        <button className="btn-secondary">Search</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table table-stack">
          <thead><tr><th>Prep item</th><th>Category</th><th className="num">Batch makes</th><th className="num">Lines</th><th className="num">Batch cost</th><th className="num">Cost per unit</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const r = coster.costLines(toCostLines(p.lines));
              const c = coster.prepCost(p.id);
              const yu = UNITS[p.yieldUnit as keyof typeof UNITS];
              return (
                <tr key={p.id} className={p.active ? "" : "text-stone-400"}>
                  <td><Link href={`/prep-items/${p.id}${selected ? `?restaurant=${selected.id}` : ""}`} className="link font-medium">{p.name}</Link>{p.code && <span className="ml-2 text-xs text-stone-400">{p.code}</span>}</td>
                  <td data-label="Category">{p.category ?? "—"}</td>
                  <td data-label="Batch makes" className="num">{num(Number(p.yieldQty), 4)} {p.yieldUnit}</td>
                  <td className="stack-hide num">{p.lines.length}</td>
                  <td data-label="Batch cost" className="num"><CostCell total={r.total} missing={r.missing} errors={r.errors} currency={cur} /></td>
                  <td data-label="Cost per unit" className="num whitespace-nowrap">{c.costPerUnit != null && yu ? `${unitMoney(c.costPerUnit, cur)} / ${p.yieldUnit}` : "—"}</td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-stone-500">No prep items yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
