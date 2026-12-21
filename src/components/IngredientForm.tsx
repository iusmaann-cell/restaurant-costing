"use client";

import { useActionState, useMemo, useState } from "react";
import { saveIngredient } from "@/actions/ingredients";
import { convert, sameDimension, UNIT_CODES, UNITS, unitsFor } from "@/lib/units";
import { num } from "@/lib/format";
import { SubmitButton } from "./SubmitButton";

type I = {
  id: string; name: string; code: string | null; category: string | null; purchaseUnit: string;
  packSize: number; packUnit: string; recipeUnit: string; yieldPct: number; notes: string | null; active: boolean;
};

export function IngredientForm({ ingredient, categories }: { ingredient?: I; categories: string[] }) {
  const [state, action] = useActionState(saveIngredient.bind(null, ingredient?.id ?? null), undefined);
  const i = ingredient;
  const [packSize, setPackSize] = useState(String(i?.packSize ?? "1"));
  const [packUnit, setPackUnit] = useState(i?.packUnit ?? "kg");
  const [recipeUnit, setRecipeUnit] = useState(i?.recipeUnit ?? "g");
  const [purchaseUnit, setPurchaseUnit] = useState(i?.purchaseUnit ?? "Pack");
  const [yieldPct, setYieldPct] = useState(String(i?.yieldPct ?? "100"));

  const recipeOptions = UNITS[packUnit as keyof typeof UNITS] ? unitsFor(UNITS[packUnit as keyof typeof UNITS].dimension) : UNIT_CODES;
  const preview = useMemo(() => {
    const size = Number(packSize);
    if (!(size > 0) || !sameDimension(packUnit, recipeUnit)) return null;
    const perPack = convert(size, packUnit, recipeUnit);
    const usable = (perPack * Number(yieldPct || 100)) / 100;
    return { perPack, usable };
  }, [packSize, packUnit, recipeUnit, yieldPct]);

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
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Purchase unit name</label>
            <input name="purchaseUnit" className="input" value={purchaseUnit} onChange={(e) => setPurchaseUnit(e.target.value)} placeholder="Bag, Tin, Carton, kg" />
          </div>
          <div>
            <label className="label">Pack size *</label>
            <input name="packSize" className="input" inputMode="decimal" value={packSize} onChange={(e) => setPackSize(e.target.value)} required />
          </div>
          <div>
            <label className="label">Pack unit *</label>
            <select
              name="packUnit"
              className="input"
              value={packUnit}
              onChange={(e) => {
                const u = e.target.value;
                setPackUnit(u);
                if (!sameDimension(u, recipeUnit)) setRecipeUnit(u === "kg" ? "g" : u === "l" ? "ml" : u === "dozen" ? "pcs" : u);
              }}
            >
              {UNIT_CODES.map((u) => <option key={u} value={u}>{u} ({UNITS[u].label})</option>)}
            </select>
          </div>
        </div>
        <p className="hint mt-2">Example: a 25 kg bag of flour is purchase unit “Bag”, pack size 25, pack unit kg. If you buy loose by the kilo, use “kg”, 1, kg.</p>
      </fieldset>

      <fieldset className="rounded-md border border-stone-200 p-4">
        <legend className="px-1 text-sm font-medium">How recipes use it</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Recipe unit *</label>
            <select name="recipeUnit" className="input" value={recipeUnit} onChange={(e) => setRecipeUnit(e.target.value)}>
              {recipeOptions.map((u) => <option key={u} value={u}>{u} ({UNITS[u].label})</option>)}
            </select>
          </div>
          <div>
            <label className="label">Yield %</label>
            <input name="yieldPct" className="input" inputMode="decimal" value={yieldPct} onChange={(e) => setYieldPct(e.target.value)} />
            <p className="hint mt-1">Usable share after cleaning or trimming. 100 if nothing is lost.</p>
          </div>
        </div>
        {preview && (
          <p className="mt-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            1 {purchaseUnit || "pack"} = {num(preview.perPack, 4)} {recipeUnit}
            {Number(yieldPct) < 100 && <>, of which {num(preview.usable, 4)} {recipeUnit} is usable</>}.
          </p>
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
