"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteModifierGroup, saveModifierGroup } from "@/actions/modifiers";
import type { ComponentOption } from "@/lib/recipe-data";
import { money } from "@/lib/format";
import { RecipeLinesTable, useRecipeLines, type InitialLine } from "./RecipeLines";

export type ModifierGroupInitial = {
  id?: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id?: string; name: string; priceDelta: number; lines: InitialLine[] }[];
};

type Payload = ReturnType<ReturnType<typeof useRecipeLines>["payload"]>;
type OptState = { key: string; id?: string; name: string; priceDelta: string; lines: InitialLine[] };

let seq = 0;

export function ModifierGroupEditor({
  initial, options, currency, restaurantName, usedBy,
}: {
  initial: ModifierGroupInitial;
  options: ComponentOption[];
  currency: string;
  restaurantName: string | null;
  usedBy: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [minSelect, setMin] = useState(String(initial.minSelect));
  const [maxSelect, setMax] = useState(String(initial.maxSelect));
  const [opts, setOpts] = useState<OptState[]>(() =>
    initial.options.length
      ? initial.options.map((o) => ({ key: `o${++seq}`, id: o.id, name: o.name, priceDelta: String(o.priceDelta), lines: o.lines }))
      : [{ key: `o${++seq}`, name: "", priceDelta: "0", lines: [] }],
  );
  const payloads = useRef(new Map<string, () => Payload>());
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const selectable = options.filter((o) => o.active && o.kind !== "menu");

  const setOpt = (key: string, patch: Partial<OptState>) => {
    setSaved(false);
    setOpts((os) => os.map((o) => (o.key === key ? { ...o, ...patch } : o)));
  };

  function save() {
    setError(null);
    const out: { id: string | null; name: string; priceDelta: number; lines: Extract<Payload, { lines: unknown }>["lines"] }[] = [];
    for (const o of opts) {
      const p = payloads.current.get(o.key)?.();
      if (!p) continue;
      if ("error" in p) return setError(`${o.name || "Option"}: ${p.error}`);
      out.push({ id: o.id ?? null, name: o.name, priceDelta: Number(o.priceDelta.replace(/,/g, "")) || 0, lines: p.lines });
    }
    start(async () => {
      const res = await saveModifierGroup(initial.id ?? null, { name, minSelect: Number(minSelect) || 0, maxSelect: Number(maxSelect) || 1, options: out });
      if (res.error) return setError(res.error);
      // New options now have ids, so the next save updates instead of adding them again.
      const ids = res.optionIds ?? [];
      const saved = opts.filter((o) => payloads.current.has(o.key));
      setOpts((os) => os.map((o) => { const i = saved.findIndex((x) => x.key === o.key); return i >= 0 && ids[i] ? { ...o, id: ids[i] } : o; }));
      setSaved(true);
      if (!initial.id && res.id) router.push(`/modifiers/${res.id}`);
      else router.refresh();
    });
  }

  function remove() {
    if (!initial.id) return;
    start(async () => {
      const res = await deleteModifierGroup(initial.id!);
      if (res.error) return setError(res.error);
      router.push("/modifiers");
    });
  }

  return (
    <div className="space-y-6">
      <div className="card grid gap-4 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label">Group name</label>
          <input className="input" value={name} onChange={(e) => (setName(e.target.value), setSaved(false))} placeholder="e.g. Choice of drink, Extra toppings" />
        </div>
        <div>
          <label className="label">Customer must pick at least</label>
          <input className="input" inputMode="numeric" value={minSelect} onChange={(e) => (setMin(e.target.value), setSaved(false))} />
        </div>
        <div>
          <label className="label">and at most</label>
          <input className="input" inputMode="numeric" value={maxSelect} onChange={(e) => (setMax(e.target.value), setSaved(false))} />
        </div>
        {usedBy.length > 0 && <p className="hint sm:col-span-4">Offered with: {usedBy.join(", ")}</p>}
      </div>

      <p className="hint">
        Each option has a price change (0 for a free swap) and the extra ingredients it uses. Costs shown{restaurantName ? ` at ${restaurantName}` : ""}.
      </p>

      {opts.map((o) => (
        <OptionCard
          key={o.key}
          opt={o}
          selectable={selectable}
          options={options}
          currency={currency}
          onChange={(patch) => setOpt(o.key, patch)}
          onRemove={opts.length > 1 ? () => (setOpts((os) => os.filter((x) => x.key !== o.key)), payloads.current.delete(o.key), setSaved(false)) : undefined}
          register={(fn) => payloads.current.set(o.key, fn)}
          onLinesChange={() => setSaved(false)}
        />
      ))}

      <button className="btn-secondary" onClick={() => setOpts((os) => [...os, { key: `o${++seq}`, name: "", priceDelta: "0", lines: [] }])}>+ Add option</button>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save choice group"}</button>
        {initial.id && (
          <button className="btn-danger" onClick={remove} disabled={pending}>Delete group</button>
        )}
        {error && <span className="text-sm text-red-700">{error}</span>}
        {saved && !error && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
    </div>
  );
}

function OptionCard({
  opt, selectable, options, currency, onChange, onRemove, register, onLinesChange,
}: {
  opt: OptState;
  selectable: ComponentOption[];
  options: ComponentOption[];
  currency: string;
  onChange: (p: Partial<OptState>) => void;
  onRemove?: () => void;
  register: (fn: () => Payload) => void;
  onLinesChange: () => void;
}) {
  const rl = useRecipeLines(options, opt.lines, onLinesChange);
  register(rl.payload);
  const delta = Number(opt.priceDelta.replace(/,/g, "")) || 0;
  return (
    <div className="card">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label className="label">Option</label>
          <input className="input" value={opt.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="e.g. Extra cheese" />
        </div>
        <div className="w-40">
          <label className="label">Price change</label>
          <input className="input text-right" inputMode="decimal" value={opt.priceDelta} onChange={(e) => onChange({ priceDelta: e.target.value })} />
        </div>
        <div className="text-sm">
          <div className="text-stone-500">Extra cost</div>
          <div className="font-medium tabular-nums">{money(rl.total, currency)}</div>
        </div>
        <div className="text-sm">
          <div className="text-stone-500">Food cost</div>
          <div className="font-medium tabular-nums">{delta > 0 ? `${((rl.total / delta) * 100).toFixed(1)}%` : rl.total > 0 ? "given free" : "—"}</div>
        </div>
        {onRemove && <button className="ml-auto text-sm text-stone-400 hover:text-red-700" onClick={onRemove}>Remove option</button>}
      </div>
      {rl.missing.length > 0 && <p className="mt-2 text-xs text-amber-700">No price yet for: {rl.missing.join(", ")}</p>}
      <RecipeLinesTable state={rl} selectable={selectable} currency={currency} listId={`opt-${opt.key}`} showNotes={false} />
    </div>
  );
}
