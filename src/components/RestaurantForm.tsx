"use client";

import { useActionState } from "react";
import { saveRestaurant } from "@/actions/restaurants";
import { SubmitButton } from "./SubmitButton";
import { ROUNDING_MODES } from "@/lib/pricing";

type R = {
  id: string; name: string; code: string | null; city: string | null; address: string | null;
  currency: string; gstPercent: number; targetFoodCostPct: number; active: boolean;
  pricesIncludeGst: boolean; roundingStep: number; roundingMode: string;
};

export function RestaurantForm({ restaurant }: { restaurant?: R }) {
  const [state, action] = useActionState(saveRestaurant.bind(null, restaurant?.id ?? null), undefined);
  const r = restaurant;
  return (
    <form action={action} className="card max-w-2xl space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Name *</label>
          <input name="name" className="input" defaultValue={r?.name} required />
        </div>
        <div>
          <label className="label">Short code</label>
          <input name="code" className="input" defaultValue={r?.code ?? ""} placeholder="e.g. GLB" />
          <p className="hint mt-1">Used in Excel uploads instead of the full name.</p>
        </div>
        <div>
          <label className="label">City</label>
          <input name="city" className="input" defaultValue={r?.city ?? ""} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Address</label>
          <input name="address" className="input" defaultValue={r?.address ?? ""} />
        </div>
        <div>
          <label className="label">Currency</label>
          <input name="currency" className="input" defaultValue={r?.currency ?? "PKR"} />
        </div>
        <div>
          <label className="label">GST %</label>
          <input name="gstPercent" className="input" inputMode="decimal" defaultValue={r?.gstPercent ?? 0} />
        </div>
        <div>
          <label className="label">Target food cost %</label>
          <input name="targetFoodCostPct" className="input" inputMode="decimal" defaultValue={r?.targetFoodCostPct ?? 30} />
          <p className="hint mt-1">Used for suggested prices. Categories and items can override it.</p>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="pricesIncludeGst" defaultChecked={r?.pricesIncludeGst ?? true} /> Menu prices include GST
        </label>
        <div>
          <label className="label">Round suggested prices to</label>
          <input name="roundingStep" className="input" inputMode="decimal" defaultValue={r?.roundingStep ?? 10} />
        </div>
        <div>
          <label className="label">Rounding</label>
          <select name="roundingMode" className="input" defaultValue={r?.roundingMode ?? "up"}>
            {ROUNDING_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={r?.active ?? true} /> Active
        </label>
      </div>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex gap-2">
        <SubmitButton>{r ? "Save changes" : "Add restaurant"}</SubmitButton>
        <a href="/restaurants" className="btn-secondary">Cancel</a>
      </div>
    </form>
  );
}
