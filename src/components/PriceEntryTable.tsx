"use client";

import { useMemo, useState, useTransition } from "react";
import { saveBulkPrices } from "@/actions/ingredients";
import { ingredientCost, pctChange } from "@/lib/costing";
import { money, unitMoney } from "@/lib/format";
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
        setMsg({ ok: `Saved ${res.saved} price${res.saved === 1 ? "" : "s"}.` });
      }
    });
  }

  return (
    <>
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Effective date</label>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label">Supplier (optional)</label>
          <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">—</option>
            {props.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Search</label>
          <input className="input" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name or category" />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only without a price</label>
        <div className="ml-auto flex items-center gap-3">
          {msg.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
          {msg.error && <span className="text-sm text-red-700">{msg.error}</span>}
          {invalid > 0 && <span className="text-sm text-red-700">{invalid} invalid value{invalid > 1 ? "s" : ""}</span>}
          <button className="btn" disabled={pending || changed.length === 0 || invalid > 0} onClick={save}>
            {pending ? "Saving…" : `Save ${changed.length || ""} price${changed.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Ingredient</th><th>Purchase unit</th><th className="num">Current price</th><th>Since</th><th className="w-40">New price</th><th className="num">Change</th><th className="num">New cost / usable unit</th></tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const v = values[r.id] ?? "";
              const n = Number(v.replace(/,/g, ""));
              const has = v.trim() !== "" && n >= 0;
              let unitCost: number | null = null;
              if (has) {
                try { unitCost = ingredientCost(n, r).effectiveCostPerRecipeUnit; } catch { unitCost = null; }
              }
              return (
                <tr key={r.id} className={has ? "bg-emerald-50/50" : ""}>
                  <td><span className="font-medium">{r.name}</span>{r.category && <span className="ml-2 text-xs text-stone-400">{r.category}</span>}</td>
                  <td className="whitespace-nowrap">{r.packLabel}</td>
                  <td className="num">{r.currentPrice != null ? money(r.currentPrice, props.currency) : <span className="text-amber-700">No price</span>}</td>
                  <td className="whitespace-nowrap text-stone-500">{r.currentDate ?? "—"}</td>
                  <td>
                    <input
                      className={`input py-1 text-right ${v.trim() && !has ? "border-red-500" : ""}`}
                      inputMode="decimal"
                      value={v}
                      onChange={(e) => setValues((s) => ({ ...s, [r.id]: e.target.value }))}
                    />
                  </td>
                  <td className="num">{has ? <Change pct={pctChange(n, r.currentPrice)} /> : ""}</td>
                  <td className="num whitespace-nowrap">{unitCost != null ? `${unitMoney(unitCost, props.currency)} / ${r.recipeUnit}` : ""}</td>
                </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-stone-500">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
