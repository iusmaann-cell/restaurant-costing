"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { simulate, type Change, type WhatIfInput } from "@/lib/what-if";
import { money, num } from "@/lib/format";

export function WhatIf({ input, currency, restaurantId }: { input: WhatIfInput; currency: string; restaurantId: string }) {
  const [changes, setChanges] = useState<(Change & { key: number })[]>([{ key: 1, scope: "all", target: "", pct: 10 }]);
  const [pctText, setPctText] = useState<Record<number, string>>({ 1: "10" });
  const [onlyChanged, setOnlyChanged] = useState(true);
  const categories = useMemo(() => [...new Set(input.ingredients.map((i) => i.category).filter(Boolean) as string[])].sort(), [input]);
  const result = useMemo(() => simulate(input, changes), [input, changes]);
  const rows = result.rows.filter((r) => !onlyChanged || Math.abs(r.costAfter - r.costBefore) > 0.005);
  let next = Math.max(0, ...changes.map((c) => c.key)) + 1;

  const set = (key: number, patch: Partial<Change>) => setChanges((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <h2 className="font-semibold">Price changes to test</h2>
        <p className="hint">Nothing is saved. Changes add up, so &quot;All +5%&quot; and &quot;Meat +10%&quot; makes meat +15%.</p>
        {changes.map((c) => (
          <div key={c.key} className="flex flex-wrap items-center gap-2">
            <select className="input w-40" value={c.scope} onChange={(e) => set(c.key, { scope: e.target.value as Change["scope"], target: "" })}>
              <option value="all">All ingredients</option>
              <option value="category">Category</option>
              <option value="ingredient">One ingredient</option>
            </select>
            {c.scope === "category" && (
              <select className="input w-56" value={c.target} onChange={(e) => set(c.key, { target: e.target.value })}>
                <option value="">Choose category…</option>
                {categories.map((x) => <option key={x}>{x}</option>)}
              </select>
            )}
            {c.scope === "ingredient" && (
              <select className="input w-64" value={c.target} onChange={(e) => set(c.key, { target: e.target.value })}>
                <option value="">Choose ingredient…</option>
                {input.ingredients.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            )}
            <input
              className="input w-24 text-right"
              inputMode="decimal"
              value={pctText[c.key] ?? String(c.pct)}
              onChange={(e) => {
                setPctText({ ...pctText, [c.key]: e.target.value });
                const v = Number(e.target.value);
                if (Number.isFinite(v)) set(c.key, { pct: v });
              }}
            />
            <span className="text-sm">%</span>
            <button className="text-sm text-stone-400 hover:text-red-700" onClick={() => setChanges((cs) => cs.filter((x) => x.key !== c.key))}>Remove</button>
          </div>
        ))}
        <button className="btn-secondary" onClick={() => (setChanges([...changes, { key: next, scope: "ingredient", target: "", pct: 10 }]), setPctText({ ...pctText, [next++]: "10" }))}>+ Add change</button>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-stone-500">Menu food cost now</div><div className="mt-1 text-2xl font-semibold">{result.avgBefore == null ? "—" : `${num(result.avgBefore, 1)}%`}</div></div>
        <div className="card"><div className="text-sm text-stone-500">After the change</div><div className="mt-1 text-2xl font-semibold">{result.avgAfter == null ? "—" : `${num(result.avgAfter, 1)}%`}</div></div>
        <div className="card"><div className="text-sm text-stone-500">Items affected</div><div className="mt-1 text-2xl font-semibold">{result.rows.filter((r) => Math.abs(r.costAfter - r.costBefore) > 0.005).length} of {result.rows.length}</div></div>
      </div>
      <p className="hint -mt-3">Menu food cost is total food cost over total price without GST, one of each priced item.</p>

      <section className="card overflow-x-auto p-0">
        <div className="flex items-center justify-between p-4">
          <h2 className="font-semibold">Effect on menu items</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Only items that change</label>
        </div>
        <table className="table">
          <thead>
            <tr><th>Item</th><th className="num">Cost now</th><th className="num">Cost after</th><th className="num">Change</th><th className="num">Price</th><th className="num">Food cost now</th><th className="num">After</th><th className="num">Target</th><th className="num">New suggested price</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/menu/${r.id}?restaurant=${restaurantId}`} className="link">{r.name}</Link></td>
                <td className="num">{money(r.costBefore, currency)}</td>
                <td className="num">{money(r.costAfter, currency)}</td>
                <td className={`num ${r.changePct && r.changePct > 0 ? "text-red-700" : "text-emerald-700"}`}>{r.changePct == null ? "—" : `${r.changePct > 0 ? "+" : ""}${num(r.changePct, 1)}%`}</td>
                <td className="num">{r.price == null ? <span className="text-stone-400">not set</span> : money(r.price, currency, 0)}</td>
                <td className="num">{r.fcBefore == null ? "—" : `${num(r.fcBefore, 1)}%`}</td>
                <td className={`num ${r.fcAfter != null && r.fcAfter > r.target ? "font-medium text-red-700" : ""}`}>{r.fcAfter == null ? "—" : `${num(r.fcAfter, 1)}%`}</td>
                <td className="num">{r.target}%</td>
                <td className="num">{r.suggested == null ? "—" : money(r.suggested, currency, 0)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="py-8 text-center text-stone-500">No items change. Pick an ingredient or category that is used in a recipe.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
