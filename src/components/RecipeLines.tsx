"use client";

import { useMemo, useState } from "react";
import { lineCost, unitsForComponent } from "@/lib/recipe-cost";
import type { ComponentOption } from "@/lib/recipe-data";
import { canConvert, UNIT_CODES } from "@/lib/units";
import { money, unitMoney } from "@/lib/format";
import { Icon } from "./Icon";

export type EditLine = { key: string; componentKey: string; search: string; quantity: string; unit: string; notes: string };
export type InitialLine = { componentKey: string; quantity: number; unit: string; notes: string | null };

let seq = 0;
const newKey = () => `l${++seq}`;
export const optionLabel = (o: ComponentOption) =>
  o.kind === "prep" ? `${o.name} (prep)` : o.kind === "menu" ? `${o.name} (menu item)` : o.name;
export const optionKey = (o: ComponentOption) => `${o.kind === "prep" ? "p" : o.kind === "menu" ? "m" : "i"}:${o.id}`;

/** State and live costing for an editable list of recipe lines. */
export function useRecipeLines(options: ComponentOption[], initial: InitialLine[], onChange?: () => void) {
  const byKey = useMemo(() => new Map(options.map((o) => [optionKey(o), o])), [options]);
  const byLabel = useMemo(() => new Map(options.map((o) => [optionLabel(o).toLowerCase(), o])), [options]);
  const [lines, setLines] = useState<EditLine[]>(() =>
    initial.map((l) => {
      const o = byKey.get(l.componentKey);
      return { key: newKey(), componentKey: l.componentKey, search: o ? optionLabel(o) : "", quantity: String(l.quantity), unit: l.unit, notes: l.notes ?? "" };
    }),
  );
  const update = (key: string, patch: Partial<EditLine>) => {
    onChange?.();
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  const pick = (key: string, text: string) => {
    onChange?.();
    const o = byLabel.get(text.trim().toLowerCase());
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l;
        if (!o) return { ...l, search: text, componentKey: "" };
        const keepUnit = !!l.quantity && canConvert(l.unit, o.unit, o.conv);
        return { ...l, search: optionLabel(o), componentKey: optionKey(o), unit: keepUnit ? l.unit : o.defaultUnit };
      }),
    );
  };
  const add = () => setLines((ls) => [...ls, { key: newKey(), componentKey: "", search: "", quantity: "", unit: "g", notes: "" }]);
  const remove = (key: string) => {
    onChange?.();
    setLines((ls) => ls.filter((x) => x.key !== key));
  };
  const computed = lines.map((l) => {
    const o = byKey.get(l.componentKey);
    const q = Number(l.quantity.replace(/,/g, ""));
    return { line: l, option: o, qty: q, ...lineCost(o, q, l.unit) };
  });
  const total = computed.reduce((s, c) => s + (c.cost ?? 0), 0);
  const missing = [...new Set(computed.flatMap((c) => c.option?.missing ?? []))].sort();
  const lineErrors = computed.filter((c) => c.line.componentKey && c.error).length;

  /** Validated payload for the server, or an error message. */
  const payload = (): { error: string } | { lines: { ingredientId: string | null; prepId: string | null; menuId: string | null; quantity: number; unit: string; notes: string | null }[] } => {
    const bad = lines.find((l) => !l.componentKey);
    if (bad) return { error: bad.search ? `"${bad.search}" is not in the list. Pick an item from the suggestions.` : "One line has nothing selected. Pick an item or remove the line." };
    return {
      lines: lines.map((l) => {
        const [t, id] = l.componentKey.split(":");
        return { ingredientId: t === "i" ? id : null, prepId: t === "p" ? id : null, menuId: t === "m" ? id : null, quantity: Number(l.quantity.replace(/,/g, "")), unit: l.unit, notes: l.notes || null };
      }),
    };
  };
  return { lines, computed, total, missing, lineErrors, update, pick, add, remove, payload };
}

/** The editable table of lines. `listId` must be unique on the page. */
export function RecipeLinesTable({
  state, selectable, currency, listId, showNotes = true,
}: {
  state: ReturnType<typeof useRecipeLines>;
  selectable: ComponentOption[];
  currency: string;
  listId: string;
  showNotes?: boolean;
}) {
  const { computed, total } = state;
  return (
    <div className="overflow-x-auto">
      <datalist id={listId}>{selectable.map((o) => <option key={optionKey(o)} value={optionLabel(o)} />)}</datalist>
      <table className="table mt-3 [&_td]:md:px-2.5 [&_th]:md:px-2.5 [&_td:first-child]:md:pl-4 [&_th:first-child]:md:pl-4 max-md:block [&_tbody]:max-md:block">
        <thead className="max-md:hidden">
          <tr><th className="min-w-44">Item</th><th>Quantity</th><th className="num">Cost</th><th className="">Share</th><th></th></tr>
        </thead>
        <tbody>
          {computed.map(({ line: l, option: o, cost, error: err }) => {
            const units: string[] = o ? unitsForComponent(o) : UNIT_CODES;
            const share = cost != null && total > 0 ? (cost / total) * 100 : null;
            return (
              <tr key={l.key} className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:border-b max-md:border-stone-200 max-md:px-4 max-md:py-3 [&>td]:max-md:border-0 [&>td]:max-md:p-0">
                <td>
                  <input
                    aria-label="Ingredient or prep item"
                    className={`input font-semibold ${l.search && !l.componentKey ? "border-amber-500" : ""}`}
                    list={listId}
                    value={l.search}
                    placeholder="Type to search…"
                    onChange={(e) => state.pick(l.key, e.target.value)}
                  />
                  {o && o.kind !== "ingredient" && <span className="mt-1 block text-[13px] text-stone-500">{o.kind === "prep" ? "Prep item" : "Menu item"}</span>}
                  {showNotes && <input aria-label={`Note for ${l.search || "line"}`} placeholder="Add a note" className="mt-1 w-full rounded bg-transparent px-1 py-0.5 text-[13px] text-stone-600 placeholder:text-stone-400" value={l.notes} onChange={(e) => state.update(l.key, { notes: e.target.value })} />}
                </td>
                <td className="max-md:order-3">
                  <div className="flex gap-2">
                    <input aria-label="Quantity" className="input w-20 text-right font-semibold tabular-nums" inputMode="decimal" value={l.quantity} onChange={(e) => state.update(l.key, { quantity: e.target.value })} />
                    <select aria-label="Unit" className="input w-20 px-2" value={l.unit} onChange={(e) => state.update(l.key, { unit: e.target.value })}>
                      {!units.includes(l.unit) && <option value={l.unit}>{l.unit}</option>}
                      {units.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </td>
                <td className="num max-md:order-4 max-md:font-semibold md:whitespace-nowrap">
                  {err && l.componentKey ? <span className="text-red-700">{err}</span> : cost != null ? money(cost, currency) : o?.missing.length ? <span className="text-amber-700">No price</span> : "—"}
                  {o?.costPerUnit != null && <div className="text-[13px] font-normal text-stone-500">{unitMoney(o.costPerUnit, currency)} / {o.unit}</div>}
                </td>
                <td className="max-md:order-5 max-md:col-span-2">
                  {share != null && (
                    <div className="md:w-14">
                      <span className="mb-1.5 block tabular-nums max-md:hidden">{share.toFixed(0)}%</span>
                      <div aria-hidden="true" className="h-1.5 rounded-full bg-track"><div className="h-full rounded-full bg-bar" style={{ width: `${share}%` }} /></div>
                    </div>
                  )}
                </td>
                <td className="max-md:order-2 max-md:self-start max-md:justify-self-end md:!pl-0">
                  <button type="button" className="flex size-11 items-center justify-center text-stone-500 hover:text-red-700" onClick={() => state.remove(l.key)} aria-label={`Remove ${l.search || "line"}`}><Icon name="close" size={18} /></button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="px-4 py-3"><button type="button" className="btn-secondary max-md:w-full" onClick={state.add}>Add line</button></div>
    </div>
  );
}
