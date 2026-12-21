"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveSupplier } from "@/actions/suppliers";
import { SubmitButton } from "./SubmitButton";

type S = { id: string; name: string; phone: string | null; notes: string | null; active: boolean };

export function SupplierForm({ supplier, onDone }: { supplier?: S; onDone?: () => void }) {
  const [state, action] = useActionState(saveSupplier.bind(null, supplier?.id ?? null), undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (!supplier) ref.current?.reset();
      onDone?.();
    }
  }, [state, supplier, onDone]);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-2">
      <div className="min-w-40 flex-1">
        <label className="label">Name *</label>
        <input name="name" className="input" defaultValue={supplier?.name} required />
      </div>
      <div className="w-40">
        <label className="label">Phone</label>
        <input name="phone" className="input" defaultValue={supplier?.phone ?? ""} />
      </div>
      <div className="min-w-40 flex-1">
        <label className="label">Notes</label>
        <input name="notes" className="input" defaultValue={supplier?.notes ?? ""} />
      </div>
      {supplier && (
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="active" value="true" defaultChecked={supplier.active} /> Active
          <input type="hidden" name="active" value="false" />
        </label>
      )}
      <SubmitButton>{supplier ? "Save" : "Add supplier"}</SubmitButton>
      {state?.error && <p className="w-full text-sm text-red-700">{state.error}</p>}
      {state?.ok && !supplier && <p className="w-full text-sm text-emerald-700">{state.ok}</p>}
    </form>
  );
}
