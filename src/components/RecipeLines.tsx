"use client";

import { useMemo, useState } from "react";
import { lineCost, unitsForComponent } from "@/lib/recipe-cost";
import type { ComponentOption } from "@/lib/recipe-data";
import { canConvert, UNIT_CODES } from "@/lib/units";
import { money, unitMoney } from "@/lib/format";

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
      <table className="table mt-3">
        <thead>
          <tr><th className="min-w-64">Ingredient or prep item</th><th className="w-28">Qty</th><th className="w-36">Unit</th><th className="num">Unit cost</th><th className="num">Line cost</th><th className="num">Share</th>{showNotes && <th>Note</th>}<th></th></tr>
        </thead>
        <tbody>
          {computed.map(({ line: l, option: o, cost, error: err }) => {
            const units: string[] = o ? unitsForComponent(o) : UNIT_CODES;
            return (
              <tr key={l.key}>
                <td>
                  <input
                    className={`input py-1 ${l.search && !l.componentKey ? "border-amber-500" : ""}`}
                    list={listId}
                    value={l.search}
                    placeholder="Type to search…"
                    onChange={(e) => state.pick(l.key, e.target.value)}
                  />
                  {o?.kind === "prep" && <span className="mt-0.5 block text-xs text-violet-700">Prep item</span>}
                  {o?.kind === "menu" && <span className="mt-0.5 block text-xs text-sky-700">Menu item</span>}
                </td>
                <td><input className="input py-1 text-right" inputMode="decimal" value={l.quantity} onChange={(e) => state.update(l.key, { quantity: e.target.value })} /></td>
                <td>
                  <select className="input py-1" value={l.unit} onChange={(e) => state.update(l.key, { unit: e.target.value })}>
                    {!units.includes(l.unit) && <option value={l.unit}>{l.unit}</option>}
                    {units.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </td>
                <td className="num whitespace-nowrap text-stone-500">
                  {o?.costPerUnit != null ? `${unitMoney(o.costPerUnit, currency)} / ${o.unit}` : o && o.missing.length ? <span className="text-amber-700">no price</span> : ""}
                </td>
                <td className="num whitespace-nowrap">{err && l.componentKey ? <span className="text-red-700">{err}</span> : cost != null ? money(cost, currency) : "—"}</td>
                <td className="num text-stone-500">{cost != null && total > 0 ? `${((cost / total) * 100).toFixed(0)}%` : ""}</td>
                {showNotes && <td><input className="input py-1" value={l.notes} onChange={(e) => state.update(l.key, { notes: e.target.value })} /></td>}
                <td><button className="text-sm text-stone-400 hover:text-red-700" onClick={() => state.remove(l.key)} aria-label="Remove line">✕</button></td>
              </tr>
            );
          })}
          <tr><td colSpan={showNotes ? 8 : 7}><button className="btn-secondary" onClick={state.add}>+ Add line</button></td></tr>
        </tbody>
      </table>
    </div>
  );
}
