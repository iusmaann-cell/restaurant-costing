"use client";

import { useActionState, useEffect, useRef } from "react";
import { addPrice } from "@/actions/ingredients";
import { SubmitButton } from "./SubmitButton";

export function PriceForm(props: {
  ingredientId: string;
  purchaseUnit: string;
  restaurants: { id: string; name: string; currency: string }[];
  suppliers: { id: string; name: string }[];
  defaultRestaurantId?: string;
  today: string;
}) {
  const [state, action] = useActionState(addPrice, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      const price = ref.current?.elements.namedItem("price") as HTMLInputElement | null;
      if (price) price.value = "";
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-6 sm:items-end">
      <input type="hidden" name="ingredientId" value={props.ingredientId} />
      <div className="sm:col-span-2">
        <label className="label">Restaurant</label>
        <select name="restaurantId" className="input" defaultValue={props.defaultRestaurantId}>
          {props.restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Price per {props.purchaseUnit}</label>
        <input name="price" className="input" inputMode="decimal" required />
      </div>
      <div>
        <label className="label">Effective date</label>
        <input name="effectiveDate" type="date" className="input" defaultValue={props.today} />
      </div>
      <div>
        <label className="label">Supplier</label>
        <select name="supplierId" className="input" defaultValue="">
          <option value="">—</option>
          {props.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <SubmitButton>Save price</SubmitButton>
      <div className="sm:col-span-6">
        <input name="notes" className="input" placeholder="Note (optional)" />
      </div>
      {state?.error && <p className="text-sm text-red-700 sm:col-span-6">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 sm:col-span-6">{state.ok}</p>}
    </form>
  );
}
