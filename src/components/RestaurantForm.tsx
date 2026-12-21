"use client";

import { useActionState } from "react";
import { saveRestaurant } from "@/actions/restaurants";
import { SubmitButton } from "./SubmitButton";

type R = {
  id: string; name: string; code: string | null; city: string | null; address: string | null;
  currency: string; gstPercent: number; targetFoodCostPct: number; active: boolean;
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
          <p className="hint mt-1">Used for suggested prices in phase 3.</p>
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
