import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { ChannelSettings } from "@/components/ChannelSettings";
import { pickRestaurant } from "@/lib/queries";
import { loadChannelView } from "@/lib/channel-data";
import { money, num } from "@/lib/format";

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const sp = await searchParams;
  const { restaurants, selected } = await pickRestaurant(sp.restaurant);
  const all = await db.channel.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const view = selected ? await loadChannelView(selected) : null;
  const cur = selected?.currency ?? "PKR";
  const priced = view?.items.filter((i) => i.menuPrice != null) ?? [];
  const unpriced = (view?.items.length ?? 0) - priced.length;
  return (
    <>
      <PageHeader
        title="Channels"
        subtitle="Dine-in, takeaway and delivery apps. Markup raises the menu price on that channel; commission is taken from what the customer pays; packaging is added for channels that use it."
        actions={selected && <Link href={`/api/export/channels?restaurant=${selected.id}`} className="btn-secondary">Download Excel</Link>}
      />
      <section className="card mb-6">
        <ChannelSettings
          channels={all.map((c) => ({ id: c.id, name: c.name, markupPct: Number(c.markupPct), commissionPct: Number(c.commissionPct), usesPackaging: c.usesPackaging, active: c.active, sortOrder: c.sortOrder }))}
        />
      </section>

      {view && (
        <section className="card overflow-x-auto p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <h2 className="font-semibold">Profit per item by channel</h2>
              <p className="hint">
                Margin = price without GST − commission − food cost − packaging. &quot;To match&quot; is the price that keeps the {view.base?.name ?? "base"} margin.
                {unpriced > 0 && ` ${unpriced} item(s) without a saved menu price are left out.`}
              </p>
            </div>
            {restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={restaurants} selectedId={selected?.id} /></Suspense>}
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Food cost</th>
                <th className="num">Packaging</th>
                {view.channels.map((c) => (
                  <th key={c.id} className="num" colSpan={2}>{c.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {priced.map((i) => (
                <tr key={i.id}>
                  <td className="whitespace-nowrap"><Link href={`/menu/${i.id}?restaurant=${selected!.id}`} className="link">{i.name}</Link></td>
                  <td className="num whitespace-nowrap">{money(i.foodCost, cur)}</td>
                  <td className="num whitespace-nowrap">{i.packagingCost ? money(i.packagingCost, cur) : <span className="text-stone-400">none</span>}</td>
                  {i.byChannel.map((r, k) => (
                    <ChannelCells key={view.channels[k].id} r={r} cur={cur} />
                  ))}
                </tr>
              ))}
              {priced.length === 0 && (
                <tr><td colSpan={3 + view.channels.length * 2} className="py-8 text-center text-stone-500">Save menu prices on the Menu pricing screen first.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

function ChannelCells({ r, cur }: { r: { price: number; margin: number; marginPct: number | null; matchPrice: number | null }; cur: string }) {
  const low = r.matchPrice != null && r.matchPrice > r.price + 0.5;
  return (
    <>
      <td className="num whitespace-nowrap border-l border-stone-100">
        {money(r.price, cur)}
        {low && <div className="text-xs text-amber-700">to match {money(r.matchPrice!, cur)}</div>}
      </td>
      <td className={`num whitespace-nowrap ${r.margin < 0 ? "text-red-700" : ""}`}>
        {money(r.margin, cur)}
        <div className="text-xs text-stone-500">{r.marginPct == null ? "" : `${num(r.marginPct, 1)}%`}</div>
      </td>
    </>
  );
}
