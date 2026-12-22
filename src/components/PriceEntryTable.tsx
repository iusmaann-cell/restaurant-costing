"use client";

import { useMemo, useState, useTransition } from "react";
import { saveBulkPrices } from "@/actions/ingredients";
import { ingredientCost, pctChange } from "@/lib/costing";
import { money, num, unitMoney } from "@/lib/format";
import { Change } from "./Change";

export type PriceEntryRow = {
  id: string; name: string; category: string | null; purchaseUnit: string;
  packCount: number; packSize: number; packUnit: string; recipeUnit: string; yieldPct: number;
  density: number; pieceQty?: number | null; pieceUnit?: string | null; packLabel: string;
  currentPrice: number | null; currentDate: string | null;
};

export function PriceEntryTable(props: {
  restaurantId: string; currency: string; today: string;
  rows: PriceEntryRow[]; suppliers: { id: string; name: string }[];
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [date, setDate] = useState(props.today);
  const [supplierId, setSupplierId] = useState("");
  const [filter, setFilter] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  const changed = useMemo(
    () =>
      Object.entries(values)
        .map(([id, v]) => ({ id, price: Number(v.replace(/,/g, "")) }))
        .filter((r) => r.price >= 0 && Number.isFinite(r.price) && String(values[r.id]).trim() !== ""),
    [values],
  );
  const invalid = Object.entries(values).filter(([, v]) => v.trim() !== "" && !(Number(v.replace(/,/g, "")) >= 0)).length;

  const visible = props.rows.filter(
    (r) =>
      (!filter || r.name.toLowerCase().includes(filter.toLowerCase()) || (r.category ?? "").toLowerCase().includes(filter.toLowerCase())) &&
      (!onlyMissing || r.currentPrice == null),
  );

  function save() {
    setMsg({});
    start(async () => {
      const res = await saveBulkPrices({
        restaurantId: props.restaurantId,
        effectiveDate: date,
        rows: changed.map((c) => ({ ingredientId: c.id, price: c.price, supplierId: supplierId || null })),
      });
      if (res.error) setMsg({ error: res.error });
      else {
        setValues({});
        setMsg({ ok: `Saved ${res.saved} price${res.saved === 1 ? "" : "s"}. Dish costs are updated.` });
      }
    });
  }

  const missing = props.rows.filter((r) => r.currentPrice == null).length;
  const status = msg.error ?? (invalid > 0 ? `${invalid} price${invalid === 1 ? " is" : "s are"} not a number` : changed.length ? `${changed.length} price${changed.length === 1 ? "" : "s"} ready to save` : (msg.ok ?? "Fill in only what changed"));
  const row = (r: PriceEntryRow) => {
    const v = values[r.id] ?? "";
    const n = Number(v.replace(/,/g, ""));
    const has = v.trim() !== "" && n >= 0;
    const price = has ? n : r.currentPrice;
    let unitCost: number | null = null;
    if (price != null) {
      try { unitCost = ingredientCost(price, r).effectiveCostPerRecipeUnit; } catch { unitCost = null; }
    }
    const type = (e: React.ChangeEvent<HTMLInputElement>) => { setMsg({}); setValues((s) => ({ ...s, [r.id]: e.target.value })); };
    return { v, has, bad: v.trim() !== "" && !has, change: has ? pctChange(n, r.currentPrice) : null, unitCost, type };
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="max-md:flex-1">
          <label className="label" htmlFor="price-date">Price date</label>
          <input id="price-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="max-md:flex-1">
          <label className="label" htmlFor="price-supplier">Supplier</label>
          <select id="price-supplier" className="input md:min-w-48" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Not set</option>
            {props.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="max-md:order-1 max-md:min-w-0 max-md:flex-1">
          <label className="label max-md:sr-only" htmlFor="price-find">Find</label>
          <input id="price-find" type="search" className="input md:w-64" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find ingredient" />
        </div>
        <button type="button" aria-pressed={onlyMissing} className={`chip max-md:order-2 md:ml-auto ${onlyMissing ? "chip-on" : ""}`} onClick={() => setOnlyMissing(!onlyMissing)}>No price {missing}</button>
        <div className="basis-full md:hidden" />
      </div>

      {/* Phone: name on the left, one big box on the right */}
      <ul className="overflow-hidden rounded-xl border border-stone-200 bg-white md:hidden">
        {visible.map((r) => {
          const x = row(r);
          return (
            <li key={r.id} className={`border-t border-stone-200 first:border-t-0 ${x.has ? "bg-emerald-50" : ""}`}>
              <label className="flex items-center gap-3 py-2.5 pr-3 pl-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.name}</span>
                  <span className="block text-sm text-stone-500">{r.packLabel}</span>
                </span>
                <span className="text-right text-[13px] font-semibold whitespace-nowrap">{x.has && <Change pct={x.change} />}</span>
                <input
                  className={`input min-h-12 w-28 shrink-0 text-right text-lg font-semibold tabular-nums placeholder:font-normal placeholder:text-stone-500 ${x.bad ? "border-red-500" : ""}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={r.currentPrice != null ? num(r.currentPrice) : "No price"}
                  value={x.v}
                  onChange={x.type}
                />
              </label>
            </li>
          );
        })}
        {visible.length === 0 && <li className="px-4 py-8 text-center text-stone-500">Nothing to show.</li>}
      </ul>

      <div className="card overflow-x-auto p-0 max-md:hidden">
        <table className="table">
          <thead>
            <tr><th>Ingredient</th><th>You buy it as</th><th className="num">Last price</th><th>New price</th><th>Change</th><th className="num">Usable cost</th></tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const x = row(r);
              return (
                <tr key={r.id} className={x.has ? "bg-emerald-50" : ""}>
                  <td className="py-2"><span className="font-semibold">{r.name}</span>{r.category && <div className="text-[13px] text-stone-500">{r.category}</div>}</td>
                  <td className="py-2">{r.packLabel}</td>
                  <td className="num py-2 whitespace-nowrap">{r.currentPrice != null ? money(r.currentPrice, props.currency) : <span className="text-amber-700">No price</span>}{r.currentDate && <div className="text-[13px] text-stone-500">{r.currentDate}</div>}</td>
                  <td className="py-2">
                    <input
                      aria-label={`New price for ${r.name}, ${r.packLabel}`}
                      className={`input w-32 text-right font-semibold tabular-nums ${x.bad ? "border-red-500" : ""}`}
                      inputMode="decimal"
                      autoComplete="off"
                      value={x.v}
                      onChange={x.type}
                    />
                  </td>
                  <td className="py-2 font-semibold whitespace-nowrap">{x.has && (r.currentPrice == null ? "First price" : <Change pct={x.change} />)}</td>
                  <td className="num py-2 whitespace-nowrap">{x.unitCost != null ? `${unitMoney(x.unitCost, props.currency)} per ${r.recipeUnit}` : "—"}</td>
                </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-stone-500">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="save-bar">
        <span role="status" className="min-w-0 flex-1 text-[15px] font-semibold">{status}</span>
        <button type="button" className="btn-secondary" disabled={pending || changed.length === 0 || invalid > 0} onClick={save}>
          {pending ? "Saving…" : `Save ${changed.length || ""} price${changed.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </>
  );
}
