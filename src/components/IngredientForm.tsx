"use client";

import { useActionState, useMemo, useState } from "react";
import { saveIngredient } from "@/actions/ingredients";
import { UNIT_CODES, UNITS } from "@/lib/units";
import { ingredientConversion, recipeUnitsPerPack } from "@/lib/costing";
import { num } from "@/lib/format";
import { SubmitButton } from "./SubmitButton";

type I = {
  id: string; name: string; code: string | null; category: string | null; purchaseUnit: string;
  packCount: number; packSize: number; packUnit: string; recipeUnit: string; yieldPct: number;
  density: number; pieceQty: number | null; pieceUnit: string | null; notes: string | null; active: boolean;
};

export function IngredientForm({ ingredient, categories }: { ingredient?: I; categories: string[] }) {
  const [state, action] = useActionState(saveIngredient.bind(null, ingredient?.id ?? null), undefined);
  const i = ingredient;
  const [packCount, setPackCount] = useState(String(i?.packCount ?? "1"));
  const [packSize, setPackSize] = useState(String(i?.packSize ?? "1"));
  const [packUnit, setPackUnit] = useState(i?.packUnit ?? "kg");
  const [recipeUnit, setRecipeUnit] = useState(i?.recipeUnit ?? "g");
  const [purchaseUnit, setPurchaseUnit] = useState(i?.purchaseUnit ?? "Pack");
  const [yieldPct, setYieldPct] = useState(String(i?.yieldPct ?? "100"));
  const [density, setDensity] = useState(String(i?.density ?? "1"));
  const [pieceQty, setPieceQty] = useState(i?.pieceQty != null ? String(i.pieceQty) : "");
  const [pieceUnit, setPieceUnit] = useState(i?.pieceUnit ?? "g");

  const input = {
    packCount: Number(packCount) || 1,
    packSize: Number(packSize),
    packUnit,
    recipeUnit,
    yieldPct: Number(yieldPct || 100),
    density: Number(density) || 1,
    pieceQty: pieceQty.trim() ? Number(pieceQty) : null,
    pieceUnit: pieceQty.trim() ? pieceUnit : null,
  };
  const perPack = input.packSize > 0 ? recipeUnitsPerPack(input) : null;
  const conv = ingredientConversion(input);
  const dims = new Set([UNITS[packUnit as keyof typeof UNITS]?.dimension, UNITS[recipeUnit as keyof typeof UNITS]?.dimension]);
  const needsDensity = dims.has("weight") && dims.has("volume");
  const autoPiece = !input.pieceQty && conv.pieceQty ? `${conv.pieceQty} ${conv.pieceUnit}` : null;

  return (
    <form action={action} className="card max-w-3xl space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label">Name *</label>
          <input name="name" className="input" defaultValue={i?.name} required placeholder="e.g. Chicken boneless" />
        </div>
        <div>
          <label className="label">Code</label>
          <input name="code" className="input" defaultValue={i?.code ?? ""} placeholder="optional" />
        </div>
        <div>
          <label className="label">Category</label>
          <input name="category" className="input" list="categories" defaultValue={i?.category ?? ""} placeholder="e.g. Meat" />
          <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
      </div>

      <fieldset className="rounded-md border border-stone-200 p-4">
        <legend className="px-1 text-sm font-medium">How you buy it</legend>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="label">Purchase unit name</label>
            <input name="purchaseUnit" className="input" value={purchaseUnit} onChange={(e) => setPurchaseUnit(e.target.value)} placeholder="Carton, Bag, Tin, kg" />
          </div>
          <div>
            <label className="label">Items in it</label>
            <input name="packCount" className="input" inputMode="decimal" value={packCount} onChange={(e) => setPackCount(e.target.value)} />
          </div>
          <div>
            <label className="label">Size of each item *</label>
            <input name="packSize" className="input" inputMode="decimal" value={packSize} onChange={(e) => setPackSize(e.target.value)} required />
          </div>
          <div>
            <label className="label">Unit *</label>
            <select name="packUnit" className="input" value={packUnit} onChange={(e) => setPackUnit(e.target.value)}>
              {UNIT_CODES.map((u) => <option key={u} value={u}>{u} ({UNITS[u].label})</option>)}
            </select>
          </div>
        </div>
        <p className="hint mt-2">
          A carton of 10 packets of 1.5 kg: Carton, 10, 1.5, kg. A 25 kg bag: Bag, 1, 25, kg. Bought loose by the kilo: kg, 1, 1, kg.
        </p>
      </fieldset>

      <fieldset className="rounded-md border border-stone-200 p-4">
        <legend className="px-1 text-sm font-medium">How recipes use it</legend>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="label">Recipe unit *</label>
            <select name="recipeUnit" className="input" value={recipeUnit} onChange={(e) => setRecipeUnit(e.target.value)}>
              {UNIT_CODES.map((u) => <option key={u} value={u}>{u} ({UNITS[u].label})</option>)}
            </select>
          </div>
          <div>
            <label className="label">Yield %</label>
            <input name="yieldPct" className="input" inputMode="decimal" value={yieldPct} onChange={(e) => setYieldPct(e.target.value)} />
            <p className="hint mt-1">Usable share after cleaning or trimming.</p>
          </div>
          <div>
            <label className="label">Density (g per ml)</label>
            <input name="density" className={`input ${needsDensity ? "border-emerald-500" : ""}`} inputMode="decimal" value={density} onChange={(e) => setDensity(e.target.value)} />
            <p className="hint mt-1">Converts weight and volume. Water 1, oil about 0.92, milk about 1.03.</p>
          </div>
          <div>
            <label className="label">1 piece equals</label>
            <div className="flex gap-1">
              <input name="pieceQty" className="input" inputMode="decimal" value={pieceQty} onChange={(e) => setPieceQty(e.target.value)} placeholder={autoPiece ? String(conv.pieceQty) : "e.g. 150"} />
              <select name="pieceUnit" className="input w-24" value={pieceUnit} onChange={(e) => setPieceUnit(e.target.value)}>
                {UNIT_CODES.filter((u) => UNITS[u].dimension !== "count").map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <p className="hint mt-1">{autoPiece ? `Blank = one item (${autoPiece}).` : "Only needed when recipes count pieces of something bought by weight or volume, or the other way round."}</p>
          </div>
        </div>
        {perPack != null ? (
          <p className="mt-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            1 {purchaseUnit || "pack"} = {num(perPack, 4)} {recipeUnit}
            {input.yieldPct < 100 && <>, of which {num((perPack * input.yieldPct) / 100, 4)} {recipeUnit} is usable</>}.
          </p>
        ) : (
          input.packSize > 0 && (
            <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Can&apos;t convert {packUnit} to {recipeUnit} yet. Fill in what 1 piece equals.
            </p>
          )
        )}
      </fieldset>

      <div>
        <label className="label">Notes</label>
        <textarea name="notes" className="input" rows={2} defaultValue={i?.notes ?? ""} />
      </div>
      {i && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={i.active} /> Active
        </label>
      )}
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex gap-2">
        <SubmitButton>{i ? "Save changes" : "Add ingredient"}</SubmitButton>
        <a href={i ? `/ingredients/${i.id}` : "/ingredients"} className="btn-secondary">Cancel</a>
      </div>
    </form>
  );
}
