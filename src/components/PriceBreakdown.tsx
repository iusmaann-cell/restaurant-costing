"use client";

import { foodCostPct, netPrice, suggestPrice, type PriceSettings } from "@/lib/pricing";
import { money, num } from "@/lib/format";
import { isOver } from "./FoodCostBar";
import { SetPriceButton } from "./SetPriceButton";

export type PricePanel = {
  itemId: string; name: string; restaurantId: string; restaurantName: string; today: string;
  price: number | null; target: number; settings: PriceSettings;
  /** Cost of the recipe as last saved. Prices are always saved against this one. */
  savedCost: number; savedCostComplete: boolean;
};

/** Where the menu price goes: food, GST and what is left. */
export function PriceBreakdown({ panel, cost, costComplete, currency }: { panel: PricePanel; cost: number; costComplete: boolean; currency: string }) {
  const { price, settings, target } = panel;
  const net = price == null ? 0 : netPrice(price, settings);
  const fc = price == null || cost <= 0 ? null : foodCostPct(cost, net);
  const gst = net * (settings.gstPercent / 100);
  const total = net + gst;
  const left = net - cost;
  const suggested = suggestPrice(cost, target, settings)?.rounded ?? null;
  const edited = Math.abs(cost - panel.savedCost) > 0.005;
  const parts = [
    { label: "Food cost", value: cost, color: "bg-red-700" },
    ...(gst > 0 ? [{ label: `GST ${num(settings.gstPercent)}%${settings.includesGst ? "" : ", added on top"}`, value: gst, color: "bg-[#a9b5ac]" }] : []),
    { label: "Left after food and GST", value: left, color: "bg-emerald-700" },
  ];
  return (
    <section className="card flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm text-stone-500">Menu price at {panel.restaurantName}</h2>
          <div className="text-4xl leading-tight font-extrabold tracking-tight tabular-nums">{price == null ? "Not set" : money(price, currency, 0)}</div>
        </div>
        {fc != null && (
          <div className="text-right">
            <div className="text-sm text-stone-500">Food cost</div>
            <div className={`text-2xl font-extrabold tabular-nums ${isOver(fc, target) ? "text-red-700" : ""}`}>{fc.toFixed(1)}%</div>
          </div>
        )}
      </div>
      {price != null && cost > 0 && (
        <>
          <div aria-hidden="true" className="flex h-8 gap-0.5 overflow-hidden rounded-lg">
            {parts.map((p) => <div key={p.label} className={p.color} style={{ width: `${Math.max(0, Math.min(100, (p.value / total) * 100))}%` }} />)}
          </div>
          <ul className="space-y-2 text-[15px]">
            {parts.map((p) => (
              <li key={p.label} className="flex items-center gap-2.5">
                <span aria-hidden="true" className={`size-3 rounded-[3px] ${p.color}`} />
                <span className="flex-1">{p.label}</span>
                <strong className="tabular-nums">{money(p.value, currency, 0)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
      {edited && <p className="text-sm text-amber-700">Showing your unsaved recipe changes. Save the recipe before you set a price.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
        <p className="min-w-0 flex-1 text-[15px]">
          {suggested == null ? "Add a recipe to get a suggested price." : (
            <>{fc != null && isOver(fc, target) ? `To get back to ${num(target, 1)}%, charge ` : `At ${num(target, 1)}% food cost, charge `}<strong className="whitespace-nowrap">{money(suggested, currency, 0)}</strong>{!costComplete && ", but the cost is incomplete"}</>
          )}
        </p>
        <SetPriceButton
          item={{ id: panel.itemId, name: panel.name, cost: panel.savedCost, costComplete: panel.savedCostComplete, target, price, suggested: suggestPrice(panel.savedCost, target, settings)?.rounded ?? null }}
          restaurantId={panel.restaurantId}
          currency={currency}
          settings={settings}
          today={panel.today}
        />
      </div>
    </section>
  );
}
