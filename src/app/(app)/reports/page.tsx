import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { pickRestaurant } from "@/lib/queries";
import { loadPricing } from "@/lib/pricing-data";
import { netPrice } from "@/lib/pricing";
import { money, num } from "@/lib/format";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const { selected } = await pickRestaurant((await searchParams).restaurant);
  if (!selected) return <PageHeader title="Reports" subtitle="Add a restaurant first." />;
  const { rows, settings } = await loadPricing(selected);
  const cur = selected.currency;

  // One of each priced item, grouped by category.
  const cats = new Map<string, { items: number; priced: number; cost: number; net: number; over: number; fcs: number[] }>();
  for (const r of rows) {
    const k = r.category ?? "Uncategorised";
    const c = cats.get(k) ?? { items: 0, priced: 0, cost: 0, net: 0, over: 0, fcs: [] };
    c.items++;
    if (r.current) {
      const net = netPrice(r.current.price, settings);
      c.priced++;
      c.cost += r.cost;
      c.net += net;
      if (r.current.foodCostPctNow != null) {
        c.fcs.push(r.current.foodCostPctNow);
        if (r.current.foodCostPctNow > r.target + 0.05) c.over++;
      }
    }
    cats.set(k, c);
  }
  const list = [...cats].sort((a, b) => a[0].localeCompare(b[0]));
  const tot = list.reduce((s, [, c]) => ({ cost: s.cost + c.cost, net: s.net + c.net, items: s.items + c.items, priced: s.priced + c.priced, over: s.over + c.over }), { cost: 0, net: 0, items: 0, priced: 0, over: 0 });
  const q = `?restaurant=${selected.id}`;
  const downloads = [
    { href: `/api/export/menu-costs${q}`, title: "Menu costs", text: "Cost of every menu item and prep item, with a line-by-line breakdown." },
    { href: `/api/templates/menu-prices${q}`, title: "Menu prices and suggestions", text: "Current price, food cost %, target and suggested price per item." },
    { href: `/api/export/channels${q}`, title: "Channel profit", text: "Price, commission, packaging and margin for every item on every channel." },
    { href: `/api/export/price-history${q}&days=365`, title: "Ingredient price history (12 months)", text: "Every price entry with the change from the previous one." },
    { href: `/api/export`, title: "Ingredients and current prices", text: "The ingredient list with today's price and unit cost per restaurant." },
  ];
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`For ${selected.name}. Uses today's ingredient prices and the latest saved menu prices.`}
      />
      <section className="card mb-6 overflow-x-auto p-0">
        <h2 className="p-4 pb-0 h2">Food cost by category</h2>
        <p className="hint px-4">One of each priced item. Food cost % = total cost ÷ total price without GST.</p>
        <table className="table table-stack mt-2">
          <thead><tr><th>Category</th><th className="num">Items</th><th className="num">Priced</th><th className="num">Cost</th><th className="num">Price ex GST</th><th className="num">Margin</th><th className="num">Food cost %</th><th className="num">Range</th><th className="num">Above target</th></tr></thead>
          <tbody>
            {list.map(([k, c]) => (
              <tr key={k}>
                <td className="font-medium">{k}</td>
                <td data-label="Dishes" className="num">{c.items}</td>
                <td className="num stack-hide">{c.priced}</td>
                <td className="stack-hide num">{money(c.cost, cur)}</td>
                <td className="stack-hide num">{money(c.net, cur)}</td>
                <td className="stack-hide num">{money(c.net - c.cost, cur)}</td>
                <td data-label="Food cost %" className="num">{c.net > 0 ? `${num((c.cost / c.net) * 100, 1)}%` : "—"}</td>
                <td className="num stack-hide text-stone-500">{c.fcs.length ? `${num(Math.min(...c.fcs), 0)}–${num(Math.max(...c.fcs), 0)}%` : "—"}</td>
                <td data-label="Above target" className={`num ${c.over ? "text-red-700" : ""}`}>{c.over || "—"}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td>Total</td><td data-label="Dishes" className="num">{tot.items}</td><td className="num stack-hide">{tot.priced}</td><td className="stack-hide num">{money(tot.cost, cur)}</td><td className="stack-hide num">{money(tot.net, cur)}</td>
              <td className="stack-hide num">{money(tot.net - tot.cost, cur)}</td><td data-label="Food cost %" className="num">{tot.net > 0 ? `${num((tot.cost / tot.net) * 100, 1)}%` : "—"}</td><td className="stack-hide"></td><td data-label="Above target" className="num">{tot.over || "—"}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="mb-3 h2">Excel downloads</h2>
        <ul className="space-y-3">
          {downloads.map((d) => (
            <li key={d.href}>
              <Link href={d.href} className="link font-medium">{d.title}</Link>
              <p className="hint">{d.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
