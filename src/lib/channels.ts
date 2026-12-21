// Pure channel maths: dine-in, takeaway, delivery apps.
import { netPrice, roundPrice, type PriceSettings } from "./pricing";

export type ChannelSettings = { markupPct: number; commissionPct: number; usesPackaging: boolean };

export type ChannelResult = {
  /** Price the customer pays on this channel (menu price + markup, rounded). */
  price: number;
  /** Price excluding GST. */
  net: number;
  /** Commission, charged on the price the customer pays. */
  commission: number;
  foodCost: number;
  packagingCost: number;
  /** What is left after GST, commission, food and packaging. */
  margin: number;
  marginPct: number | null;
  /** Food + packaging as % of the net price. */
  costPct: number | null;
};

export function channelPrice(menuPrice: number, ch: Pick<ChannelSettings, "markupPct">, s: PriceSettings): number {
  if (!ch.markupPct) return menuPrice;
  return roundPrice(menuPrice * (1 + ch.markupPct / 100), s.roundingStep, s.roundingMode);
}

export function channelEconomics(menuPrice: number, foodCost: number, packagingCost: number, ch: ChannelSettings, s: PriceSettings): ChannelResult {
  const price = channelPrice(menuPrice, ch, s);
  const net = netPrice(price, s);
  const commission = price * (ch.commissionPct / 100);
  const pack = ch.usesPackaging ? packagingCost : 0;
  const margin = net - commission - foodCost - pack;
  return {
    price,
    net,
    commission,
    foodCost,
    packagingCost: pack,
    margin,
    marginPct: net > 0 ? (margin / net) * 100 : null,
    costPct: net > 0 ? ((foodCost + pack) / net) * 100 : null,
  };
}

/**
 * Lowest channel price that keeps the same money margin as `targetMargin`
 * (usually the dine-in margin), before rounding.
 */
export function priceForMargin(targetMargin: number, foodCost: number, packagingCost: number, ch: ChannelSettings, s: PriceSettings): number | null {
  const pack = ch.usesPackaging ? packagingCost : 0;
  const netShare = s.includesGst ? 1 / (1 + s.gstPercent / 100) : 1;
  const k = netShare - ch.commissionPct / 100;
  if (k <= 0) return null;
  return (targetMargin + foodCost + pack) / k;
}
