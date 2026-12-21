import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { CostCell } from "@/components/CostCell";
import { loadCosting } from "@/lib/recipe-data";
import { pickRestaurant } from "@/lib/queries";
import { loadModifierGroups, optionCosts } from "@/lib/modifier-data";
import { money } from "@/lib/format";

export default async function ModifiersPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  const [{ coster }, groups] = await Promise.all([loadCosting(selected?.id ?? null), loadModifierGroups()]);
  const cur = selected?.currency ?? "PKR";
  const qs = selected ? `?restaurant=${selected.id}` : "";
  return (
    <>
      <PageHeader
        title="Choices"
        subtitle="Add-ons and swaps customers pick, such as extra cheese, choice of drink or spice level. Each option has a price change and the ingredients it adds."
        actions={<Link href={`/modifiers/new${qs}`} className="btn">Add choice group</Link>}
      />
      {restaurants.length > 1 && (
        <div className="mb-4 flex items-center gap-2 text-sm">Costs at <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected?.id} /></Suspense></div>
      )}
      {groups.length === 0 && <p className="card text-stone-500">No choice groups yet. Add one, then tick it on the menu items that offer it.</p>}
      <div className="space-y-4">
        {groups.map((g) => (
          <section key={g.id} className="card overflow-x-auto">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                <Link href={`/modifiers/${g.id}${qs}`} className="link">{g.name}</Link>
                <span className="ml-2 text-xs font-normal text-stone-500">pick {g.minSelect === g.maxSelect ? g.minSelect : `${g.minSelect} to ${g.maxSelect}`}</span>
              </h2>
              <span className="hint">{g.menuItems.length ? `On ${g.menuItems.map((m) => m.menuItem.name).join(", ")}` : "Not on any menu item yet"}</span>
            </div>
            <table className="table">
              <thead><tr><th>Option</th><th className="num">Price change</th><th className="num">Extra cost</th><th className="num">Margin</th><th className="num">Food cost</th></tr></thead>
              <tbody>
                {optionCosts(g, coster).map((o) => (
                  <tr key={o.id}>
                    <td>{o.name}</td>
                    <td className="num">{o.priceDelta ? money(o.priceDelta, cur) : "free"}</td>
                    <td className="num"><CostCell total={o.cost} missing={o.missing} errors={o.errors} currency={cur} /></td>
                    <td className={`num ${o.priceDelta - o.cost < 0 ? "text-red-700" : ""}`}>{money(o.priceDelta - o.cost, cur)}</td>
                    <td className="num">{o.priceDelta > 0 ? `${((o.cost / o.priceDelta) * 100).toFixed(1)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </>
  );
}
