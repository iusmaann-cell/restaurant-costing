"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { uploadSales } from "@/actions/sales";

export function SalesUpload({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(uploadSales, undefined);
  useEffect(() => {
    if (state?.periodId) router.push(`/menu-engineering?restaurant=${restaurantId}&period=${state.periodId}`);
  }, [state?.periodId, restaurantId, router]);
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-5 sm:items-end">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <div>
        <label className="label" htmlFor="sp-name">Period name</label>
        <input id="sp-name" name="name" className="input" defaultValue={first.toLocaleString("en", { month: "long", year: "numeric" })} />
      </div>
      <div>
        <label className="label" htmlFor="sp-start">From</label>
        <input id="sp-start" name="startDate" type="date" className="input" defaultValue={iso(first)} />
      </div>
      <div>
        <label className="label" htmlFor="sp-end">To</label>
        <input id="sp-end" name="endDate" type="date" className="input" defaultValue={iso(last)} />
      </div>
      <div>
        <label className="label" htmlFor="sp-file">Sales file</label>
        <input id="sp-file" name="file" type="file" accept=".xlsx,.csv" className="text-sm" />
      </div>
      <button className="btn" disabled={pending}>{pending ? "Uploading…" : "Upload sales"}</button>
      {state?.error && <p className="text-sm text-red-700 sm:col-span-5">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 sm:col-span-5">{state.ok}</p>}
    </form>
  );
}
