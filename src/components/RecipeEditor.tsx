"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMenuItem, deletePrepItem, saveMenuItem, savePrepItem } from "@/actions/recipes";
import type { ComponentOption } from "@/lib/recipe-data";
import { UNIT_CODES, UNITS } from "@/lib/units";
import { money, num, unitMoney } from "@/lib/format";
import { RecipeLinesTable, useRecipeLines } from "./RecipeLines";
import { Icon } from "./Icon";
import { PriceBreakdown, type PricePanel } from "./PriceBreakdown";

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
  menuKind?: "item" | "combo";
  modifierGroupIds?: string[];
  lines: { componentKey: string; quantity: number; unit: string; notes: string | null }[];
};

export function RecipeEditor(props: {
  kind: "prep" | "menu";
  initial: RecipeEditorInitial;
  options: ComponentOption[];
  categories: string[];
  restaurants: { id: string; name: string }[];
  modifierGroups?: { id: string; name: string; options: string }[];
  costContext: { restaurantName: string | null; currency: string };
  /** Menu price at the selected restaurant; the breakdown follows the recipe as it is edited. */
  pricePanel?: PricePanel;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { kind, initial, options } = props;
  // Menu items can only be used inside other menu items (combos), never themselves.
  const selectable = options.filter((o) => o.active && o.id !== initial.id && !(kind === "prep" && o.kind === "menu"));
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
  const [menuKind, setMenuKind] = useState<"item" | "combo">(initial.menuKind ?? "item");
  const [groupIds, setGroupIds] = useState<string[]>(initial.modifierGroupIds ?? []);
  const [restaurantIds, setRestaurantIds] = useState<string[]>(initial.restaurantIds ?? props.restaurants.map((r) => r.id));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const cur = props.costContext.currency;

  const rl = useRecipeLines(options, initial.lines, () => setSaved(false));
  const { total, missing, lineErrors } = rl;
  const yieldNum = Number(yieldQty);
  const perYield = kind === "prep" && yieldNum > 0 ? total / yieldNum : null;

  function save() {
    setError(null);
    const p = rl.payload();
    if ("error" in p) return setError(p.error);
    const payloadLines = p.lines;
    start(async () => {
      const res =
        kind === "prep"
          ? await savePrepItem(initial.id ?? null, {
              name, code, category, notes, active, yieldQty: Number(yieldQty), yieldUnit, lines: payloadLines,
              density: Number(density) || 1, pieceQty: pieceQty.trim() ? Number(pieceQty) : null, pieceUnit: pieceQty.trim() ? pieceUnit : null,
            })
          : await saveMenuItem(initial.id ?? null, {
              name, code, category, description: notes, active, restaurantIds, lines: payloadLines, kind: menuKind, modifierGroupIds: groupIds,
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

  const recipeSection = (
      <section className="card p-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
          <h2 className="h2">{kind === "prep" ? "Recipe for one batch" : menuKind === "combo" ? "What's in the combo (menu items, drinks, extras)" : "Recipe for one serving"}</h2>
          <span className="hint">
            {props.costContext.restaurantName ? `Costs use ${props.costContext.restaurantName} prices` : "Add a restaurant and prices to see costs"}
          </span>
        </div>
        <RecipeLinesTable state={rl} selectable={selectable} currency={cur} listId="components" />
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
  );

  return (
    <div className="space-y-6">
      <details className="group rounded-xl border border-stone-200 bg-white" open={!initial.id}>
        <summary className="flex min-h-13 items-center justify-between px-5 font-bold"><span>{initial.id ? "Details" : "About this " + (kind === "prep" ? "prep item" : menuKind === "combo" ? "deal" : "dish")}</span><span className="text-stone-500 transition-transform group-open:rotate-90"><Icon name="right" /></span></summary>
      <div className="grid gap-4 border-t border-stone-200 p-5 sm:grid-cols-4">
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
        <div className={kind === "prep" ? "sm:col-span-4" : "sm:col-span-2"}>
          <label className="label">{kind === "prep" ? "Method / notes" : "Description"}</label>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {kind === "menu" && (
          <div>
            <label className="label">Type</label>
            <select className="input" value={menuKind} onChange={(e) => setMenuKind(e.target.value as "item" | "combo")}>
              <option value="item">Dish</option>
              <option value="combo">Combo / deal</option>
            </select>
          </div>
        )}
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
        {kind === "menu" && props.modifierGroups && props.modifierGroups.length > 0 && (
          <div className="sm:col-span-4">
            <span className="label">Choices offered with this item</span>
            <div className="flex flex-wrap gap-4">
              {props.modifierGroups.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-sm" title={g.options}>
                  <input type="checkbox" checked={groupIds.includes(g.id)} onChange={(e) => setGroupIds((ids) => (e.target.checked ? [...ids, g.id] : ids.filter((x) => x !== g.id)))} />
                  {g.name}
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
      </div>
      </details>
      {props.pricePanel || props.children ? (
        <div className="grid items-start gap-7 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0 max-lg:order-2">{recipeSection}</div>
          <div className="min-w-0 space-y-7">
            {props.pricePanel && <PriceBreakdown panel={props.pricePanel} cost={total} costComplete={missing.length === 0 && lineErrors === 0 && rl.lines.length > 0} currency={cur} />}
            {props.children}
          </div>
        </div>
      ) : (
        recipeSection
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending} onClick={save}>{pending ? "Saving…" : initial.id ? "Save changes" : kind === "prep" ? "Add prep item" : "Add dish"}</button>
        <a href={kind === "prep" ? "/prep-items" : "/menu"} className="btn-secondary">Back</a>
        {saved && <span className="text-sm text-emerald-700">Saved.</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
        {initial.id && <button className="btn-danger ml-auto" disabled={pending} onClick={remove}>Delete</button>}
      </div>
    </div>
  );
}
