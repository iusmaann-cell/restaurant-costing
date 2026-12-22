"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { saveMenuPrices } from "@/actions/pricing";
import { foodCostPct, netPrice, type PriceSettings } from "@/lib/pricing";
import { money, num } from "@/lib/format";
import { FoodCostBar, isOver } from "./FoodCostBar";
import { Icon } from "./Icon";

export type PriceableItem = { id: string; name: string; cost: number; costComplete: boolean; target: number; price: number | null; suggested: number | null };

const round = "flex size-14 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white disabled:opacity-50";

/** Set one price with its food cost updating as you type. Full screen on a phone. */
export function SetPriceDialog({ item, restaurantId, currency, settings, today, onClose, onSaved }: {
  item: PriceableItem; restaurantId: string; currency: string; settings: PriceSettings; today: string;
  onClose: () => void; onSaved: (name: string, price: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const first = item.price == null || isOver(foodCostPct(item.cost, netPrice(item.price, settings)), item.target) ? (item.suggested ?? item.price) : item.price;
  const [value, setValue] = useState(first == null ? "" : first.toLocaleString("en-US"));
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);

  const n = Number(value.replace(/,/g, ""));
  const valid = value.trim() !== "" && Number.isFinite(n) && n > 0;
  const step = settings.roundingStep > 0 ? settings.roundingStep : 10;
  const set = (x: number) => setValue(Math.max(0, x).toLocaleString("en-US"));
  const net = valid ? netPrice(n, settings) : 0;
  const fc = valid && item.cost > 0 ? foodCostPct(item.cost, net) : null;
  const gst = net * (settings.gstPercent / 100);
  const quick = [
    ...(item.price != null ? [{ label: "Now", price: item.price }] : []),
    ...(item.suggested != null ? [{ label: "Suggested", price: item.suggested }] : []),
  ];

  function save() {
    setError(null);
    start(async () => {
      const res = await saveMenuPrices({ restaurantId, effectiveDate: date, rows: [{ menuItemId: item.id, price: n, note: note || null }] });
      if (res.error) setError(res.error);
      else {
        onSaved(item.name, n);
        ref.current?.close();
      }
    });
  }

  return (
    <dialog
      ref={ref}
      aria-label={`Set price for ${item.name}`}
      onClose={onClose}
      className="m-auto w-full max-w-md bg-stone-100 text-ink backdrop:bg-black/50 max-md:h-dvh max-md:max-h-none max-md:max-w-none md:rounded-2xl"
    >
      <form
        className="flex min-h-full flex-col"
        onSubmit={(e) => { e.preventDefault(); if (valid && !pending) save(); }}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <h2 className="text-xl font-extrabold">{item.name}</h2>
          <button type="button" aria-label="Close" className="-mr-2 flex size-11 items-center justify-center" onClick={() => ref.current?.close()}><Icon name="close" size={24} /></button>
        </div>
        <div className="flex flex-1 flex-col gap-5 px-5 py-4">
          <div className="text-center">
            <label htmlFor="new-price" className="text-[15px] text-stone-500">
              New menu price, {settings.includesGst ? "with" : "without"} GST
            </label>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={`Lower by ${step}`} className={round} disabled={!valid} onClick={() => set(n - step)}><Icon name="minus" size={24} /></button>
              <input
                id="new-price"
                inputMode="decimal"
                autoComplete="off"
                className="w-full min-w-0 flex-1 bg-transparent text-center text-[52px] leading-tight font-extrabold tracking-tight tabular-nums"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <button type="button" aria-label={`Raise by ${step}`} className={round} onClick={() => set((valid ? n : 0) + step)}><Icon name="plus" size={24} /></button>
            </div>
          </div>
          {quick.length > 0 && (
            <div className="flex gap-3">
              {quick.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  aria-pressed={n === q.price}
                  onClick={() => set(q.price)}
                  className={`flex min-h-15 flex-1 flex-col items-center justify-center rounded-xl border-2 ${n === q.price ? "border-emerald-700 bg-emerald-50" : "border-stone-300 bg-white"}`}
                >
                  <span className="text-[13px] text-stone-500">{q.label}</span>
                  <span className="text-lg font-bold tabular-nums">{num(q.price)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="card flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <span className="font-bold">Food cost</span>
              <strong className={`text-3xl leading-none tabular-nums ${isOver(fc, item.target) ? "text-red-700" : ""}`}>{fc == null ? "—" : `${fc.toFixed(1)}%`}</strong>
            </div>
            <FoodCostBar value={fc} target={item.target} height={16} />
            <p role="status" className={`text-[15px] ${isOver(fc, item.target) ? "text-red-700" : ""}`}>
              {fc == null ? "Enter a price to see the food cost." : isOver(fc, item.target) ? `${(fc - item.target).toFixed(1)} points above your ${num(item.target, 1)}% target` : `Within your ${num(item.target, 1)}% target`}
            </p>
            {!item.costComplete && <p className="text-sm text-amber-700">The cost is incomplete because a price or recipe line is missing.</p>}
          </div>
          <dl className="text-[15px]">
            {[
              ["Cost to make", money(item.cost, currency, 0)],
              [`GST ${num(settings.gstPercent)}%${settings.includesGst ? "" : " (added on top)"}`, valid ? money(gst, currency, 0) : "—"],
              ["Left after food and GST", valid ? money(net - item.cost, currency, 0) : "—"],
              ...(item.price != null ? [["Left at today's price", money(netPrice(item.price, settings) - item.cost, currency, 0)]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex min-h-11 items-center justify-between border-t border-stone-200 first:border-t-0"><dt>{k}</dt><dd className="font-bold tabular-nums">{v}</dd></div>
            ))}
          </dl>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="price-from">From</label><input id="price-from" type="date" required className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div><label className="label" htmlFor="price-note">Note</label><input id="price-note" className="input" maxLength={300} placeholder="optional" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
        </div>
        <div className="sticky bottom-0 border-t border-stone-200 bg-white px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          <button className="btn min-h-13 w-full text-[17px]" disabled={!valid || pending}>{pending ? "Saving…" : valid ? `Save ${money(n, currency, Number.isInteger(n) ? 0 : 2)}` : "Save price"}</button>
        </div>
      </form>
    </dialog>
  );
}
