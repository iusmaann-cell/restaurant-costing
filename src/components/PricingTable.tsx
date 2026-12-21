"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { saveMenuPrices } from "@/actions/pricing";
import { foodCostPct, netPrice, type PriceSettings } from "@/lib/pricing";
import type { PricingRow } from "@/lib/pricing-data";
import { money, num } from "@/lib/format";

function Pct({ value, target }: { value: number | null | undefined; target: number }) {
  if (value == null) return <span className="text-stone-400">—</span>;
  const over = value > target + 0.05;
  const near = !over && value > target - 2;
  return <span className={`font-medium ${over ? "text-red-700" : near ? "text-amber-700" : "text-emerald-700"}`}>{value.toFixed(1)}%</span>;
}

type Filter = "all" | "over" | "unpriced" | "drift";

export function PricingTable(props: { restaurantId: string; currency: string; today: string; settings: PriceSettings; rows: PricingRow[] }) {
  const { settings, currency: cur } = props;
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [date, setDate] = useState(props.today);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();

  const parsed = (id: string) => {
    const v = values[id]?.replace(/,/g, "").trim();
    if (!v) return null;
    const n = Number(v);
    return n > 0 ? n : NaN;
  };
  const changed = props.rows.filter((r) => {
    const n = parsed(r.id);
    return n != null && !Number.isNaN(n);
  });
  const invalid = props.rows.filter((r) => Number.isNaN(parsed(r.id) as number)).length;

  const counts = useMemo(
    () => ({
      over: props.rows.filter((r) => r.current?.foodCostPctNow != null && r.current.foodCostPctNow > r.target + 0.05).length,
      unpriced: props.rows.filter((r) => !r.current).length,
      drift: props.rows.filter((r) => r.current?.costChangePct != null && Math.abs(r.current.costChangePct) >= 5).length,
    }),
    [props.rows],
  );
  const visible = props.rows.filter((r) => {
    if (q && !`${r.name} ${r.category ?? ""} ${r.code ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "over") return r.current?.foodCostPctNow != null && r.current.foodCostPctNow > r.target + 0.05;
    if (filter === "unpriced") return !r.current;
    if (filter === "drift") return r.current?.costChangePct != null && Math.abs(r.current.costChangePct) >= 5;
    return true;
  });

  function fillSuggested(ids: string[]) {
    setValues((v) => {
      const next = { ...v };
      for (const r of props.rows) if (ids.includes(r.id) && r.suggested) next[r.id] = String(r.suggested);
      return next;
    });
  }

  function save() {
    setMsg({});
    start(async () => {
      const res = await saveMenuPrices({
        restaurantId: props.restaurantId,
        effectiveDate: date,
        rows: changed.map((r) => ({ menuItemId: r.id, price: parsed(r.id)!, note: notes[r.id] || null })),
      });
      if (res.error) setMsg({ error: res.error });
      else {
        setValues({});
        setNotes({});
        setMsg({ ok: `Saved ${res.saved} price${res.saved === 1 ? "" : "s"} with their cost snapshots.` });
      }
    });
  }

  const tab = (f: Filter, label: string, n?: number) => (
    <button key={f} className={filter === f ? "btn" : "btn-secondary"} onClick={() => setFilter(f)}>
      {label}{n != null && n > 0 ? ` (${n})` : ""}
    </button>
  );

  return (
    <>
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {tab("all", "All items")}
          {tab("over", "Above target", counts.over)}
          {tab("drift", "Cost changed 5%+", counts.drift)}
          {tab("unpriced", "No price yet", counts.unpriced)}
        </div>
        <input className="input w-48" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="ml-auto flex flex-wrap items-end gap-3">
          <button className="btn-secondary" onClick={() => fillSuggested(visible.map((r) => r.id))}>Fill suggested prices</button>
          <div>
            <label className="label">Effective date</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <button className="btn" disabled={pending || changed.length === 0 || invalid > 0} onClick={save}>
            {pending ? "Saving…" : `Save ${changed.length || ""} price${changed.length === 1 ? "" : "s"}`}
          </button>
        </div>
        {(msg.ok || msg.error || invalid > 0) && (
          <p className={`w-full text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.ok ?? msg.error ?? `${invalid} invalid price(s)`}</p>
        )}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Menu item</th>
              <th className="num">Cost now</th>
              <th className="num">Menu price</th>
              <th className="num">Food cost now</th>
              <th className="num">Target</th>
              <th className="num">Cost change since priced</th>
              <th className="num">Suggested</th>
              <th className="w-32">New price</th>
              <th className="num">New food cost</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const n = parsed(r.id);
              const newFc = n && !Number.isNaN(n) ? foodCostPct(r.cost, netPrice(n, settings)) : null;
              return (
                <tr key={r.id} className={n ? "bg-emerald-50/50" : ""}>
                  <td>
                    <Link href={`/menu/${r.id}?restaurant=${props.restaurantId}`} className="link font-medium">{r.name}</Link>
                    {r.category && <span className="ml-2 text-xs text-stone-400">{r.category}</span>}
                  </td>
                  <td className="num whitespace-nowrap">
                    {r.hasRecipe ? money(r.cost, cur) : <span className="text-amber-700">no recipe</span>}
                    {r.hasRecipe && !r.costComplete && (
                      <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800" title={[...r.missing.map((m) => `No price: ${m}`), ...r.errors].join("\n")}>incomplete</span>
                    )}
                  </td>
                  <td className="num whitespace-nowrap">{r.current ? money(r.current.price, cur, 0) : "—"}</td>
                  <td className="num"><Pct value={r.current?.foodCostPctNow} target={r.target} /></td>
                  <td className="num text-stone-500">{num(r.target, 1)}%</td>
                  <td className="num">
                    {r.current?.costChangePct != null && Math.abs(r.current.costChangePct) >= 0.05 ? (
                      <span className={r.current.costChangePct > 0 ? "text-red-700" : "text-emerald-700"}>
                        {r.current.costChangePct > 0 ? "▲" : "▼"} {Math.abs(r.current.costChangePct).toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                  <td className="num whitespace-nowrap">
                    {r.suggested ? (
                      <button className="link" title="Use this price" onClick={() => setValues((v) => ({ ...v, [r.id]: String(r.suggested) }))}>
                        {money(r.suggested, cur, 0)}
                      </button>
                    ) : "—"}
                  </td>
                  <td>
                    <input
                      className={`input py-1 text-right ${Number.isNaN(n as number) ? "border-red-500" : ""}`}
                      inputMode="decimal"
                      value={values[r.id] ?? ""}
                      onChange={(e) => setValues((v) => ({ ...v, [r.id]: e.target.value }))}
                    />
                  </td>
                  <td className="num"><Pct value={newFc} target={r.target} /></td>
                  <td><input className="input py-1" value={notes[r.id] ?? ""} onChange={(e) => setNotes((x) => ({ ...x, [r.id]: e.target.value }))} /></td>
                </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={10} className="py-8 text-center text-stone-500">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="hint mt-3">
        Food cost % = cost ÷ price {settings.includesGst ? `excluding ${settings.gstPercent}% GST` : "(prices exclude GST)"}. Suggested prices aim for the target and are rounded by the restaurant&apos;s rounding rule.
      </p>
    </>
  );
}
