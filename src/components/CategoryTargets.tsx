"use client";

import { useState, useTransition } from "react";
import { saveCategoryTargets } from "@/actions/pricing";

export function CategoryTargets(props: { restaurantId: string; defaultTarget: number; categories: string[]; targets: Record<string, number> }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(props.categories.map((c) => [c, props.targets[c] != null ? String(props.targets[c]) : ""])),
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (props.categories.length === 0) return null;
  return (
    <section className="card mt-6 max-w-2xl">
      <h2 className="font-semibold">Target food cost % by menu category</h2>
      <p className="hint mb-3">Leave blank to use the restaurant target ({props.defaultTarget}%).</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {props.categories.map((c) => (
          <label key={c} className="flex items-center justify-between gap-3 text-sm">
            <span>{c}</span>
            <input
              className="input w-24 py-1 text-right"
              inputMode="decimal"
              placeholder={String(props.defaultTarget)}
              value={values[c] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [c]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          className="btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await saveCategoryTargets({
                restaurantId: props.restaurantId,
                targets: Object.entries(values).map(([category, v]) => ({ category, pct: v.trim() ? Number(v) : null })),
              });
              setMsg(res.error ?? "Saved.");
            })
          }
        >
          {pending ? "Saving…" : "Save targets"}
        </button>
        {msg && <span className={`text-sm ${msg === "Saved." ? "text-emerald-700" : "text-red-700"}`}>{msg}</span>}
      </div>
    </section>
  );
}
