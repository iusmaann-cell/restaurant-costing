"use client";

import { useRef, useState, useTransition } from "react";
import { commitImport, previewImport } from "@/actions/import";
import type { Preview, RowStatus } from "@/lib/import";

const STATUS: Record<RowStatus, { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-emerald-100 text-emerald-800" },
  update: { label: "Update", cls: "bg-sky-100 text-sky-800" },
  unchanged: { label: "No change", cls: "bg-stone-100 text-stone-600" },
  skip: { label: "Skipped", cls: "bg-stone-100 text-stone-500" },
  error: { label: "Error", cls: "bg-red-100 text-red-800" },
};

type Kind = "ingredients" | "prices" | "recipes" | "menu-prices";

export function ImportWizard({ restaurants, initialKind = "ingredients" }: { restaurants: { id: string; name: string }[]; initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function formData() {
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("restaurantId", restaurantId);
    if (file) fd.set("file", file);
    return fd;
  }
  function reset() {
    setPreview(null);
    setMsg({});
  }
  function check() {
    reset();
    start(async () => {
      const res = await previewImport(formData());
      if (res.error) setMsg({ error: res.error });
      else setPreview(res.preview!);
    });
  }
  function commit() {
    start(async () => {
      const res = await commitImport(formData());
      if (res.error) setMsg({ error: res.error });
      else {
        setMsg({ ok: kind === "prices" || kind === "menu-prices" ? `Done: ${res.created} prices saved.` : `Done: ${res.created} added, ${res.updated} updated.` });
        setPreview(null);
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  }

  const toSave = preview ? preview.counts.new + preview.counts.update : 0;
  const rows = preview?.rows.filter((r) => !onlyIssues || r.status === "error" || r.messages.length > 0) ?? [];

  return (
    <div className="space-y-6">
      <section className="card space-y-4">
        <div className="flex flex-wrap gap-2">
          {(["ingredients", "prices", "recipes", "menu-prices"] as const).map((k) => (
            <button key={k} className={kind === k ? "btn" : "btn-secondary"} onClick={() => { setKind(k); reset(); }}>
              {{ ingredients: "1. Ingredients", prices: "2. Ingredient prices", recipes: "3. Menu & recipes", "menu-prices": "4. Menu prices" }[k]}
            </button>
          ))}
        </div>
        {kind === "ingredients" ? (
          <p className="text-sm text-stone-600">
            Add or update the shared ingredient list: names, categories, purchase units, recipe units and yield.{" "}
            <a className="link" href="/api/templates/ingredients">Download the ingredients template</a>.
          </p>
        ) : kind === "menu-prices" ? (
          <div className="space-y-3 text-sm text-stone-600">
            <p>Set menu prices in Excel. The template lists every item sold at the restaurant with its cost now, current price, food cost % and suggested price. Fill the New Price column; blank rows are skipped. Each saved price keeps a snapshot of its cost.</p>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input w-auto" value={restaurantId} onChange={(e) => { setRestaurantId(e.target.value); reset(); }}>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <a className="btn-secondary" href={`/api/templates/menu-prices?restaurant=${restaurantId}`}>Download menu prices template</a>
            </div>
          </div>
        ) : kind === "recipes" ? (
          <div className="space-y-2 text-sm text-stone-600">
            <p>
              Add prep items, menu items and their recipes in one file with three sheets. Every item listed on the Recipes sheet gets its recipe replaced by the file.
            </p>
            <p>
              <a className="link" href="/api/templates/recipes">Download the empty recipes template</a> or{" "}
              <a className="link" href="/api/templates/recipes?filled=1">download your current menu and recipes</a> to edit and upload again.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-stone-600">
            <p>Upload prices for one or more restaurants. The template comes filled in with every ingredient and its current price, so you only type the new prices.</p>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input w-auto" value={restaurantId} onChange={(e) => { setRestaurantId(e.target.value); reset(); }}>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <a className="btn-secondary" href={`/api/templates/prices?restaurant=${restaurantId}`}>Download prices template</a>
            </div>
            <p className="hint">Rows with an empty Restaurant column use the restaurant selected here.</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
          <input ref={fileRef} type="file" accept={kind === "recipes" ? ".xlsx" : ".xlsx,.csv"} onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} className="text-sm" />
          <button className="btn" disabled={!file || pending} onClick={check}>{pending && !preview ? "Checking…" : "Check file"}</button>
        </div>
        {msg.error && <p className="text-sm text-red-700">{msg.error}</p>}
        {msg.ok && <p className="text-sm text-emerald-700">{msg.ok}</p>}
      </section>

      {preview && (
        <section className="card space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(Object.keys(STATUS) as RowStatus[]).filter((s) => preview.counts[s]).map((s) => (
              <span key={s} className={`rounded px-2 py-1 ${STATUS[s].cls}`}>{preview.counts[s]} {STATUS[s].label.toLowerCase()}</span>
            ))}
            <label className="ml-2 flex items-center gap-1"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} /> Only rows with notes or errors</label>
            <div className="ml-auto flex gap-2">
              <button className="btn-secondary" onClick={reset}>Cancel</button>
              <button className="btn" disabled={pending || preview.counts.error > 0 || toSave === 0} onClick={commit}>
                {pending ? "Saving…" : preview.counts.error > 0 ? "Fix errors to continue" : `Save ${toSave} row${toSave === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
          {preview.counts.error > 0 && (
            <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800">
              {preview.counts.error} row{preview.counts.error > 1 ? "s have" : " has"} errors. Fix them in Excel and upload the file again. Nothing has been saved yet.
            </p>
          )}
          <div className="max-h-[60vh] overflow-auto">
            <table className="table">
              <thead className="sticky top-0"><tr><th>Row</th><th>Status</th>{preview.columns.map((c) => <th key={c}>{c}</th>)}<th>Notes</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.rowNumber} className={r.status === "error" ? "bg-red-50/60" : ""}>
                    <td className="text-stone-500">{r.rowNumber}</td>
                    <td><span className={`rounded px-2 py-0.5 text-xs ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span></td>
                    {r.cells.map((c, i) => <td key={i}>{c}</td>)}
                    <td className={r.status === "error" ? "text-red-700" : "text-stone-600"}>{r.messages.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
