"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { simulate, type Change, type WhatIfInput } from "@/lib/what-if";
import { money, num } from "@/lib/format";
import { FoodCost, FoodCostBar, isOver } from "./FoodCostBar";

export function WhatIf({ input, currency, restaurantId }: { input: WhatIfInput; currency: string; restaurantId: string }) {
  const [changes, setChanges] = useState<(Change & { key: number })[]>([{ key: 1, scope: "all", target: "", pct: 10 }]);
  const [pctText, setPctText] = useState<Record<number, string>>({ 1: "10" });
  const [onlyChanged, setOnlyChanged] = useState(true);
  const categories = useMemo(() => [...new Set(input.ingredients.map((i) => i.category).filter(Boolean) as string[])].sort(), [input]);
  const result = useMemo(() => simulate(input, changes), [input, changes]);
  const rows = result.rows.filter((r) => !onlyChanged || Math.abs(r.costAfter - r.costBefore) > 0.005);
  let next = Math.max(0, ...changes.map((c) => c.key)) + 1;

  const set = (key: number, patch: Partial<Change>) => setChanges((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  const affected = result.rows.filter((r) => Math.abs(r.costAfter - r.costBefore) > 0.005).length;
  const overAfter = result.rows.filter((r) => isOver(r.fcAfter, r.target)).length;
  const setPct = (key: number, text: string) => {
    setPctText((t) => ({ ...t, [key]: text }));
    const v = Number(text);
    if (Number.isFinite(v)) set(key, { pct: Math.max(-100, v) });
  };
  const change = (r: (typeof rows)[number]) => (r.changePct == null || Math.abs(r.changePct) < 0.05 ? "Same" : `${r.changePct > 0 ? "Up" : "Down"} ${num(Math.abs(r.changePct), 1)}%`);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(300px,1fr)_2.4fr]">
      <section className="card space-y-5">
        <div>
          <h2 className="h2">Ingredient prices</h2>
          <p className="hint mt-1">Changes add up: all +5% and Meat +10% makes meat +15%.</p>
        </div>
        {changes.map((c) => (
          <div key={c.key} className="space-y-2 border-t border-stone-200 pt-4">
            <div className="flex gap-2">
              <select aria-label="What changes" className="input" value={c.scope} onChange={(e) => set(c.key, { scope: e.target.value as Change["scope"], target: "" })}>
                <option value="all">All ingredients</option>
                <option value="category">Category</option>
                <option value="ingredient">One ingredient</option>
              </select>
              <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold text-stone-500 hover:text-red-700" onClick={() => setChanges((cs) => cs.filter((x) => x.key !== c.key))}>Remove</button>
            </div>
            {c.scope === "category" && (
              <select aria-label="Category" className="input" value={c.target} onChange={(e) => set(c.key, { target: e.target.value })}>
                <option value="">Choose category…</option>
                {categories.map((x) => <option key={x}>{x}</option>)}
              </select>
            )}
            {c.scope === "ingredient" && (
              <select aria-label="Ingredient" className="input" value={c.target} onChange={(e) => set(c.key, { target: e.target.value })}>
                <option value="">Choose ingredient…</option>
                {input.ingredients.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            )}
            <div className="flex items-center gap-3">
              <input aria-label="Change in percent, slider" type="range" min={-50} max={100} step={1} className="h-11 min-w-0 flex-1" value={c.pct} onChange={(e) => setPct(c.key, e.target.value)} />
              <span className="flex items-center gap-1 font-semibold">
                <input aria-label="Change in percent" className="input w-20 text-right tabular-nums" inputMode="text" value={pctText[c.key] ?? String(c.pct)} onChange={(e) => setPct(c.key, e.target.value)} />%
              </span>
            </div>
          </div>
        ))}
        <button type="button" className="btn-secondary w-full" onClick={() => (setChanges([...changes, { key: next, scope: "ingredient", target: "", pct: 10 }]), setPctText({ ...pctText, [next++]: "10" }))}>Add another change</button>
      </section>

      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-end gap-x-12 gap-y-3">
          <div>
            <div className="text-sm text-stone-500">Food cost now</div>
            <div className="text-[32px] leading-tight font-bold tabular-nums">{result.avgBefore == null ? "—" : `${result.avgBefore.toFixed(1)}%`}</div>
          </div>
          <div>
            <div className="text-sm text-stone-500">After the change</div>
            <div className="text-[52px] leading-none font-extrabold tracking-tight tabular-nums">{result.avgAfter == null ? "—" : `${result.avgAfter.toFixed(1)}%`}</div>
          </div>
          <p className="text-[15px]"><strong className="text-xl">{overAfter}</strong> above target, {affected} of {result.rows.length} dishes affected</p>
        </div>
        <label className="mb-2 flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Only dishes that change</label>

        <ul className="md:hidden">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2.5 border-t border-stone-200 py-3">
              <span className="flex justify-between gap-3 font-semibold">
                <Link href={`/menu/${r.id}?restaurant=${restaurantId}`}>{r.name}</Link>
                {r.fcAfter == null ? <span className="font-normal text-stone-500">{r.price == null ? "No price" : "—"}</span> : (
                  <span className="whitespace-nowrap tabular-nums"><span className="font-normal text-stone-500">{r.fcBefore?.toFixed(1)}% to </span><span className={isOver(r.fcAfter, r.target) ? "text-red-700" : ""}>{r.fcAfter.toFixed(1)}%</span></span>
                )}
              </span>
              <FoodCostBar value={r.fcAfter} target={r.target} height={6} />
              <span className="flex justify-between gap-3 text-sm text-stone-500 tabular-nums"><span>Cost {money(r.costAfter, currency)}, {change(r).toLowerCase()}</span><span>Suggested {r.suggested == null ? "—" : money(r.suggested, currency, 0)}</span></span>
            </li>
          ))}
          {rows.length === 0 && <li className="border-t border-stone-200 py-6 text-stone-500">No dishes change. Pick an ingredient or category that is used in a recipe.</li>}
        </ul>

        <div className="card overflow-x-auto p-0 max-md:hidden">
          <table className="table">
            <thead><tr><th>Dish</th><th className="num">Cost now</th><th className="num">Cost after</th><th className="num">Price</th><th className="w-44">Food cost after</th><th className="num">Suggested</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/menu/${r.id}?restaurant=${restaurantId}`} className="font-semibold hover:underline">{r.name}</Link></td>
                  <td className="num whitespace-nowrap">{money(r.costBefore, currency)}</td>
                  <td className="num whitespace-nowrap"><span className="font-semibold">{money(r.costAfter, currency)}</span><div className="text-[13px] text-stone-500">{change(r)}</div></td>
                  <td className="num whitespace-nowrap">{r.price == null ? <span className="text-stone-500">Not set</span> : money(r.price, currency, 0)}</td>
                  <td><FoodCost value={r.fcAfter} target={r.target} /></td>
                  <td className="num whitespace-nowrap">{r.suggested == null ? "—" : money(r.suggested, currency, 0)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-stone-500">No dishes change. Pick an ingredient or category that is used in a recipe.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="hint mt-3">Nothing here is saved. Food cost across the menu is total food cost over total price without GST, one of each priced dish.</p>
      </div>
    </div>
  );
}
