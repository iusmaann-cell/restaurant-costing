"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveMenuPackaging } from "@/actions/recipes";
import type { ComponentOption } from "@/lib/recipe-data";
import { RecipeLinesTable, useRecipeLines, type InitialLine } from "./RecipeLines";

/** Boxes, bags, cutlery etc. added when the item goes out on takeaway or delivery. */
export function PackagingEditor({ menuItemId, options, initial, currency }: { menuItemId: string; options: ComponentOption[]; initial: InitialLine[]; currency: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ error?: string; ok?: boolean }>({});
  const [pending, start] = useTransition();
  const rl = useRecipeLines(options, initial, () => setMsg({}));
  const selectable = options.filter((o) => o.active && o.kind !== "menu");
  const save = () => {
    const p = rl.payload();
    if ("error" in p) return setMsg({ error: p.error });
    start(async () => {
      const r = await saveMenuPackaging(menuItemId, p.lines);
      setMsg(r.error ? { error: r.error } : { ok: true });
      if (!r.error) router.refresh();
    });
  };
  return (
    <section className="card mt-6">
      <h2 className="font-semibold">Takeaway and delivery packaging</h2>
      <p className="hint">Added to the cost only on channels that use packaging. Add boxes, bags, sauce cups and cutlery as ingredients first.</p>
      <RecipeLinesTable state={rl} selectable={selectable} currency={currency} listId="packaging-options" showNotes={false} />
      <div className="mt-3 flex items-center gap-3">
        <button className="btn-secondary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save packaging"}</button>
        {msg.error && <span className="text-sm text-red-700">{msg.error}</span>}
        {msg.ok && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
    </section>
  );
}
