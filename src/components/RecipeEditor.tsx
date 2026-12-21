"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMenuItem, deletePrepItem, saveMenuItem, savePrepItem } from "@/actions/recipes";
import { lineCost, unitsForComponent } from "@/lib/recipe-cost";
import type { ComponentOption } from "@/lib/recipe-data";
import { canConvert, UNIT_CODES, UNITS } from "@/lib/units";
import { money, num, unitMoney } from "@/lib/format";

type Line = { key: string; componentKey: string; search: string; quantity: string; unit: string; notes: string };

export type RecipeEditorInitial = {
  id?: string;
  name: string;
  code: string;
  category: string;
  notes: string; // description for menu items
  active: boolean;
  yieldQty?: string;
  yieldUnit?: string;
  density?: string;
  pieceQty?: string;
  pieceUnit?: string;
  restaurantIds?: string[];
  targetFoodCostPct?: string;
  lines: { componentKey: string; quantity: number; unit: string; notes: string | null }[];
};

let seq = 0;
const newKey = () => `l${++seq}`;
const label = (o: ComponentOption) => (o.kind === "prep" ? `${o.name} (prep)` : o.name);

export function RecipeEditor(props: {
  kind: "prep" | "menu";
  initial: RecipeEditorInitial;
  options: ComponentOption[];
  categories: string[];
  restaurants: { id: string; name: string }[];
  costContext: { restaurantName: string | null; currency: string };
}) {
  const router = useRouter();
  const { kind, initial, options } = props;
  const byKey = useMemo(() => new Map(options.map((o) => [`${o.kind === "prep" ? "p" : "i"}:${o.id}`, o])), [options]);
  const byLabel = useMemo(() => new Map(options.map((o) => [label(o).toLowerCase(), o])), [options]);
  // A prep item can't use itself.
  const selectable = options.filter((o) => o.active && !(kind === "prep" && o.kind === "prep" && o.id === initial.id));

  const [name, setName] = useState(initial.name);
  const [code, setCode] = useState(initial.code);
  const [category, setCategory] = useState(initial.category);
  const [notes, setNotes] = useState(initial.notes);
  const [active, setActive] = useState(initial.active);
  const [yieldQty, setYieldQty] = useState(initial.yieldQty ?? "1");
  const [yieldUnit, setYieldUnit] = useState(initial.yieldUnit ?? "kg");
  const [density, setDensity] = useState(initial.density ?? "1");
  const [pieceQty, setPieceQty] = useState(initial.pieceQty ?? "");
  const [pieceUnit, setPieceUnit] = useState(initial.pieceUnit ?? "g");
  const [target, setTarget] = useState(initial.targetFoodCostPct ?? "");
  const [restaurantIds, setRestaurantIds] = useState<string[]>(initial.restaurantIds ?? props.restaurants.map((r) => r.id));
  const [lines, setLines] = useState<Line[]>(() =>
    initial.lines.map((l) => {
      const o = byKey.get(l.componentKey);
      return { key: newKey(), componentKey: l.componentKey, search: o ? label(o) : "", quantity: String(l.quantity), unit: l.unit, notes: l.notes ?? "" };
    }),
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const cur = props.costContext.currency;

  function update(key: string, patch: Partial<Line>) {
    setSaved(false);
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }
  function pickComponent(key: string, text: string) {
    const o = byLabel.get(text.trim().toLowerCase());
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l;
        if (!o) return { ...l, search: text, componentKey: "" };
        const ck = `${o.kind === "prep" ? "p" : "i"}:${o.id}`;
        const keepUnit = !!l.quantity && canConvert(l.unit, o.unit, o.conv);
        return { ...l, search: label(o), componentKey: ck, unit: keepUnit ? l.unit : o.defaultUnit };
      }),
    );
    setSaved(false);
  }

  const computed = lines.map((l) => {
    const o = byKey.get(l.componentKey);
    const q = Number(l.quantity.replace(/,/g, ""));
    return { line: l, option: o, qty: q, ...lineCost(o, q, l.unit) };
  });
  const total = computed.reduce((s, c) => s + (c.cost ?? 0), 0);
  const missing = [...new Set(computed.flatMap((c) => c.option?.missing ?? []))].sort();
  const lineErrors = computed.filter((c) => c.line.componentKey && c.error).length;
  const yieldNum = Number(yieldQty);
  const perYield = kind === "prep" && yieldNum > 0 ? total / yieldNum : null;

  function save() {
    setError(null);
    const bad = lines.find((l) => !l.componentKey);
    if (bad) return setError(bad.search ? `"${bad.search}" is not an ingredient or prep item. Pick one from the list.` : "One line has nothing selected. Pick an item or remove the line.");
    const payloadLines = lines.map((l) => {
      const [t, id] = l.componentKey.split(":");
      return { ingredientId: t === "i" ? id : null, prepId: t === "p" ? id : null, quantity: Number(l.quantity.replace(/,/g, "")), unit: l.unit, notes: l.notes || null };
    });
    start(async () => {
      const res =
        kind === "prep"
          ? await savePrepItem(initial.id ?? null, {
              name, code, category, notes, active, yieldQty: Number(yieldQty), yieldUnit, lines: payloadLines,
              density: Number(density) || 1, pieceQty: pieceQty.trim() ? Number(pieceQty) : null, pieceUnit: pieceQty.trim() ? pieceUnit : null,
            })
          : await saveMenuItem(initial.id ?? null, {
              name, code, category, description: notes, active, restaurantIds, lines: payloadLines,
              targetFoodCostPct: target.trim() ? Number(target) : null,
            });
      if (res.error) setError(res.error);
      else if (!initial.id) router.push(`/${kind === "prep" ? "prep-items" : "menu"}/${res.id}`);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }
  function remove() {
    if (!initial.id || !confirm(`Delete ${name}? This cannot be undone.`)) return;
    start(async () => {
      const res = kind === "prep" ? await deletePrepItem(initial.id!) : await deleteMenuItem(initial.id!);
      if (res.error) setError(res.error);
      else router.push(kind === "prep" ? "/prep-items" : "/menu");
    });
  }

  return (
    <div className="space-y-6">
      <section className="card grid gap-4 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label">Name *</label>
          <input className="input" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} placeholder={kind === "prep" ? "e.g. Karahi gravy" : "e.g. Chicken karahi (half)"} />
        </div>
        <div>
          <label className="label">Code</label>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="optional" />
        </div>
        <div>
          <label className="label">Category</label>
          <input className="input" list="recipe-categories" value={category} onChange={(e) => setCategory(e.target.value)} />
          <datalist id="recipe-categories">{props.categories.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        {kind === "prep" && (
          <>
            <div>
              <label className="label">One batch makes *</label>
              <input className="input" inputMode="decimal" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
            </div>
            <div>
              <label className="label">Unit *</label>
              <select className="input" value={yieldUnit} onChange={(e) => setYieldUnit(e.target.value)}>
                {UNIT_CODES.map((u) => <option key={u} value={u}>{u} ({UNITS[u].label})</option>)}
              </select>
            </div>
          </>
        )}
        {kind === "prep" && (
          <>
            <div>
              <label className="label">Density (g per ml)</label>
              <input className="input" inputMode="decimal" value={density} onChange={(e) => setDensity(e.target.value)} />
            </div>
            <div>
              <label className="label">1 piece equals</label>
              <div className="flex gap-1">
                <input className="input" inputMode="decimal" value={pieceQty} onChange={(e) => setPieceQty(e.target.value)} placeholder="optional" />
                <select className="input w-24" value={pieceUnit} onChange={(e) => setPieceUnit(e.target.value)}>
                  {UNIT_CODES.filter((u) => UNITS[u].dimension !== "count").map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <p className="hint sm:col-span-2 self-end pb-2">Optional conversions, so other recipes can use this prep by ml, g or pieces whatever the batch unit is.</p>
          </>
        )}
        <div className={kind === "prep" ? "sm:col-span-4" : "sm:col-span-3"}>
          <label className="label">{kind === "prep" ? "Method / notes" : "Description"}</label>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {kind === "menu" && (
          <div>
            <label className="label">Target food cost %</label>
            <input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Category / restaurant default" />
          </div>
        )}
        {kind === "menu" && props.restaurants.length > 0 && (
          <div className="sm:col-span-4">
            <span className="label">Sold at</span>
            <div className="flex flex-wrap gap-4">
              {props.restaurants.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={restaurantIds.includes(r.id)}
                    onChange={(e) => setRestaurantIds((ids) => (e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id)))}
                  />
                  {r.name}
                </label>
              ))}
            </div>
          </div>
        )}
        {initial.id && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active
          </label>
        )}
      </section>

      <section className="card p-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
          <h2 className="font-semibold">{kind === "prep" ? "Recipe for one batch" : "Recipe for one serving"}</h2>
          <span className="hint">
            {props.costContext.restaurantName ? `Costs use ${props.costContext.restaurantName} prices` : "Add a restaurant and prices to see costs"}
          </span>
        </div>
        <datalist id="components">{selectable.map((o) => <option key={`${o.kind}${o.id}`} value={label(o)} />)}</datalist>
        <div className="overflow-x-auto">
          <table className="table mt-3">
            <thead>
              <tr><th className="min-w-64">Ingredient or prep item</th><th className="w-28">Qty</th><th className="w-36">Unit</th><th className="num">Unit cost</th><th className="num">Line cost</th><th className="num">Share</th><th>Note</th><th></th></tr>
            </thead>
            <tbody>
              {computed.map(({ line: l, option: o, cost, error: err }) => {
                const units: string[] = o ? unitsForComponent(o) : UNIT_CODES;
                return (
                  <tr key={l.key}>
                    <td>
                      <input
                        className={`input py-1 ${l.search && !l.componentKey ? "border-amber-500" : ""}`}
                        list="components"
                        value={l.search}
                        placeholder="Type to search…"
                        onChange={(e) => pickComponent(l.key, e.target.value)}
                      />
                      {o?.kind === "prep" && <span className="mt-0.5 block text-xs text-violet-700">Prep item</span>}
                    </td>
                    <td><input className="input py-1 text-right" inputMode="decimal" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} /></td>
                    <td>
                      <select className="input py-1" value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value })}>
                        {!units.includes(l.unit) && <option value={l.unit}>{l.unit}</option>}
                        {units.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </td>
                    <td className="num whitespace-nowrap text-stone-500">
                      {o?.costPerUnit != null ? `${unitMoney(o.costPerUnit, cur)} / ${o.unit}` : o && o.missing.length ? <span className="text-amber-700">no price</span> : ""}
                    </td>
                    <td className="num whitespace-nowrap">
                      {err && l.componentKey ? <span className="text-red-700">{err}</span> : cost != null ? money(cost, cur) : "—"}
                    </td>
                    <td className="num text-stone-500">{cost != null && total > 0 ? `${((cost / total) * 100).toFixed(0)}%` : ""}</td>
                    <td><input className="input py-1" value={l.notes} onChange={(e) => update(l.key, { notes: e.target.value })} /></td>
                    <td><button className="text-sm text-stone-400 hover:text-red-700" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line">✕</button></td>
                  </tr>
                );
              })}
              <tr>
                <td colSpan={8}>
                  <button className="btn-secondary" onClick={() => setLines((ls) => [...ls, { key: newKey(), componentKey: "", search: "", quantity: "", unit: "g", notes: "" }])}>+ Add line</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end justify-end gap-8 border-t border-stone-200 bg-stone-50 px-5 py-4">
          {kind === "prep" && (
            <div className="text-right">
              <div className="hint">Cost per {yieldUnit}</div>
              <div className="text-lg font-semibold">{perYield != null ? unitMoney(perYield, cur) : "—"}</div>
            </div>
          )}
          <div className="text-right">
            <div className="hint">{kind === "prep" ? `Batch cost (${num(yieldNum, 4)} ${yieldUnit})` : "Cost per serving"}</div>
            <div className="text-2xl font-semibold">{money(total, cur)}</div>
          </div>
        </div>
        {(missing.length > 0 || lineErrors > 0) && (
          <div className="border-t border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
            {missing.length > 0 && <p>Cost is incomplete. No price yet for: {missing.join(", ")}.</p>}
            {lineErrors > 0 && <p>{lineErrors} line(s) have a problem and are not counted.</p>}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending} onClick={save}>{pending ? "Saving…" : initial.id ? "Save changes" : kind === "prep" ? "Add prep item" : "Add menu item"}</button>
        <a href={kind === "prep" ? "/prep-items" : "/menu"} className="btn-secondary">Back</a>
        {saved && <span className="text-sm text-emerald-700">Saved.</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
        {initial.id && <button className="btn-danger ml-auto" disabled={pending} onClick={remove}>Delete</button>}
      </div>
    </div>
  );
}
