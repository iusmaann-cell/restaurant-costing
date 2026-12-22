"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { saveMenuPrices } from "@/actions/pricing";
import { foodCostPct, netPrice, type PriceSettings } from "@/lib/pricing";
import type { PricingRow } from "@/lib/pricing-data";
import { money, num } from "@/lib/format";
import { FoodCost, FoodCostBar, isOver } from "./FoodCostBar";
import { SetPriceDialog } from "./SetPriceDialog";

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
  const [editing, setEditing] = useState<PricingRow | null>(null);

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
      over: props.rows.filter((r) => isOver(r.current?.foodCostPctNow, r.target)).length,
      unpriced: props.rows.filter((r) => !r.current).length,
      drift: props.rows.filter((r) => r.current?.costChangePct != null && Math.abs(r.current.costChangePct) >= 5).length,
    }),
    [props.rows],
  );
  // What needs a decision comes first: furthest above target, then no price yet, then the rest by category.
  const sorted = useMemo(() => {
    const rank = (r: PricingRow) => (isOver(r.current?.foodCostPctNow, r.target) ? 0 : r.current ? 2 : 1);
    const gap = (r: PricingRow) => (r.current?.foodCostPctNow ?? 0) - r.target;
    return [...props.rows].sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? gap(b) - gap(a) : 0));
  }, [props.rows]);
  const visible = sorted.filter((r) => {
    if (q && !`${r.name} ${r.category ?? ""} ${r.code ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "over") return isOver(r.current?.foodCostPctNow, r.target);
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
        setMsg({ ok: `Saved ${res.saved} price${res.saved === 1 ? "" : "s"} with today\u2019s costs.` });
      }
    });
  }

  const tab = (f: Filter, label: string, n: number) => (
    <button key={f} type="button" aria-pressed={filter === f} className={`chip ${filter === f ? "chip-on" : ""}`} onClick={() => setFilter(f)}>
      {label} {n}
    </button>
  );
  const over = (r: PricingRow) => isOver(r.current?.foodCostPctNow, r.target);
  const needsPrice = (r: PricingRow) => r.suggested != null && (!r.current || over(r));
  const suggestable = visible.filter(needsPrice);

  const costChange = (r: PricingRow) => {
    const c = r.current?.costChangePct;
    if (c == null) return null;
    if (Math.abs(c) < 0.05) return <span className="text-stone-500">No change since priced</span>;
    return <span className={c >= 5 ? "text-red-700" : "text-stone-500"}>{c > 0 ? "Up" : "Down"} {Math.abs(c).toFixed(1)}% since priced</span>;
  };
  const cost = (r: PricingRow) =>
    r.hasRecipe ? (
      <>
        {money(r.cost, cur)}
        {!r.costComplete && <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800" title={[...r.missing.map((m) => `No price: ${m}`), ...r.errors].join("\n")}>incomplete</span>}
      </>
    ) : (
      <span className="text-amber-700">No recipe</span>
    );

  const status = msg.error ?? (invalid > 0 ? `${invalid} price${invalid === 1 ? " is" : "s are"} not a number` : changed.length ? `${changed.length} new price${changed.length === 1 ? "" : "s"} ready to save` : (msg.ok ?? "Type a new price, or use the suggested one"));

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <div className="chips">
          {tab("all", "All dishes", props.rows.length)}
          {tab("over", "Above target", counts.over)}
          {tab("drift", "Cost moved 5%+", counts.drift)}
          {tab("unpriced", "No price yet", counts.unpriced)}
        </div>
        <input type="search" aria-label="Search dishes" className="input md:ml-auto md:w-56" placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn-secondary max-md:hidden" disabled={suggestable.length === 0} onClick={() => fillSuggested(suggestable.map((r) => r.id))}>Fill suggested prices</button>
      </div>

      {/* Phone: tap a dish to set its price */}
      {msg.ok && <p role="status" className="mb-3 font-semibold text-emerald-700 md:hidden">{msg.ok}</p>}
      <ul className="overflow-hidden rounded-xl border border-stone-200 bg-white md:hidden">
        {visible.map((r) => (
          <li key={r.id} className="border-t border-stone-200 first:border-t-0">
            <button type="button" className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left" onClick={() => { setMsg({}); setEditing(r); }}>
              <span className="flex w-full justify-between gap-3 font-semibold">
                <span>{r.name}</span>
                <span className={`tabular-nums ${over(r) ? "text-red-700" : r.current ? "" : "text-emerald-700"}`}>
                  {r.current ? (r.current.foodCostPctNow == null ? "—" : `${r.current.foodCostPctNow.toFixed(1)}%`) : "Set price"}
                </span>
              </span>
              <FoodCostBar value={r.current?.foodCostPctNow} target={r.target} height={6} />
              <span className="flex w-full justify-between gap-3 text-sm text-stone-500 tabular-nums">
                <span>Cost {cost(r)}</span>
                <span>{r.current ? money(r.current.price, cur, 0) : "No price"}</span>
              </span>
            </button>
          </li>
        ))}
        {visible.length === 0 && <li className="px-4 py-8 text-center text-stone-500">Nothing to show.</li>}
      </ul>

      <div className="card overflow-x-auto p-0 max-md:hidden">
        <table className="table">
          <thead>
            <tr><th>Dish</th><th className="num">Cost now</th><th className="num">Price</th><th className="w-40">Food cost</th><th>New price</th><th className="w-44">New food cost</th></tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const n = parsed(r.id);
              const ok = n != null && !Number.isNaN(n);
              const newFc = ok && r.cost > 0 ? foodCostPct(r.cost, netPrice(n, settings)) : null;
              return (
                <tr key={r.id} className={ok ? "bg-emerald-50" : ""}>
                  <td>
                    <Link href={`/menu/${r.id}?restaurant=${props.restaurantId}`} className="font-semibold hover:underline">{r.name}</Link>
                    <div className="text-[13px] text-stone-500">{r.category ?? "No category"}, target {num(r.target, 1)}%</div>
                  </td>
                  <td className="num whitespace-nowrap">{cost(r)}<div className="text-[13px]">{costChange(r)}</div></td>
                  <td className="num whitespace-nowrap">{r.current ? money(r.current.price, cur, 0) : <span className="text-stone-500">Not set</span>}</td>
                  <td><FoodCost value={r.current?.foodCostPctNow} target={r.target} /></td>
                  <td>
                    <div className="flex items-center gap-1">
                      <input
                        aria-label={`New price for ${r.name}`}
                        className={`input w-28 text-right font-semibold tabular-nums ${Number.isNaN(n as number) ? "border-red-500" : ""}`}
                        inputMode="decimal"
                        value={values[r.id] ?? ""}
                        onChange={(e) => { setMsg({}); setValues((v) => ({ ...v, [r.id]: e.target.value })); }}
                      />
                      {needsPrice(r) ? (
                        <button type="button" className="min-h-11 px-2 text-sm font-semibold whitespace-nowrap text-emerald-700 hover:underline" onClick={() => fillSuggested([r.id])}>Use {num(r.suggested)}</button>
                      ) : (
                        r.current?.foodCostPctNow != null && <span className="px-2 text-sm whitespace-nowrap text-stone-500">On target</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {ok && (
                      <div className="flex flex-col gap-2">
                        {newFc != null && <FoodCost value={newFc} target={r.target} />}
                        <input aria-label={`Note for ${r.name}`} placeholder="Note (optional)" className="w-full border-b border-stone-300 bg-transparent py-1 text-sm" value={notes[r.id] ?? ""} onChange={(e) => setNotes((x) => ({ ...x, [r.id]: e.target.value }))} />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-stone-500">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="save-bar max-md:hidden">
        <span role="status" className="font-semibold">{status}</span>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[15px]">From <input type="date" className="input w-auto text-ink" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <button type="button" className="btn-secondary" disabled={pending || changed.length === 0 || invalid > 0} onClick={save}>
            {pending ? "Saving…" : `Save ${changed.length || ""} price${changed.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
      <p className="hint mt-3">
        Food cost % = cost ÷ price {settings.includesGst ? `excluding ${num(settings.gstPercent)}% GST` : "(prices exclude GST)"}. The mark on each bar is the target. Suggested prices use the restaurant&apos;s rounding rule.
      </p>
      {editing && (
        <SetPriceDialog
          key={editing.id}
          item={{ id: editing.id, name: editing.name, cost: editing.cost, costComplete: editing.costComplete, target: editing.target, price: editing.current?.price ?? null, suggested: editing.suggested }}
          restaurantId={props.restaurantId}
          currency={cur}
          settings={settings}
          today={props.today}
          onClose={() => setEditing(null)}
          onSaved={(name, price) => setMsg({ ok: `Saved ${name} at ${money(price, cur, 0)}.` })}
        />
      )}
    </>
  );
}
