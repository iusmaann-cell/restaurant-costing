"use client";

import { useState } from "react";
import { SupplierForm } from "./SupplierForm";

type S = { id: string; name: string; phone: string | null; notes: string | null; active: boolean; priceCount: number };

export function SupplierRow({ s }: { s: S }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <tr>
        <td colSpan={5} className="bg-stone-50">
          <SupplierForm supplier={s} onDone={() => setEditing(false)} />
          <button className="mt-2 text-sm text-stone-500" onClick={() => setEditing(false)}>Cancel</button>
        </td>
      </tr>
    );
  return (
    <tr className={s.active ? "" : "text-stone-400"}>
      <td className="font-medium">{s.name}{!s.active && " (inactive)"}</td>
      <td data-label="Phone">{s.phone ?? "—"}</td>
      <td data-label="Notes">{s.notes ?? "—"}</td>
      <td data-label="Price entries" className="num">{s.priceCount}</td>
      <td className="text-right"><button className="link" onClick={() => setEditing(true)}>Edit</button></td>
    </tr>
  );
}
