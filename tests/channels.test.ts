import { describe, expect, it } from "vitest";
import { channelEconomics, priceForMargin } from "../src/lib/channels";

const s = { gstPercent: 16, includesGst: true, roundingStep: 10, roundingMode: "up" };

describe("channel economics", () => {
  it("dine-in has no commission or packaging", () => {
    const r = channelEconomics(1160, 300, 50, { markupPct: 0, commissionPct: 0, usesPackaging: false }, s);
    expect(r.price).toBe(1160);
    expect(r.net).toBeCloseTo(1000);
    expect(r.margin).toBeCloseTo(700);
    expect(r.costPct).toBeCloseTo(30);
  });
  it("delivery adds markup, commission on the customer price, and packaging", () => {
    const r = channelEconomics(1160, 300, 50, { markupPct: 10, commissionPct: 25, usesPackaging: true }, s);
    expect(r.price).toBe(1280); // 1276 rounded up to 10
    expect(r.commission).toBeCloseTo(320);
    expect(r.net).toBeCloseTo(1103.45, 1);
    expect(r.margin).toBeCloseTo(1103.45 - 320 - 300 - 50, 1);
  });
  it("finds the price that keeps the dine-in margin", () => {
    const ch = { markupPct: 0, commissionPct: 25, usesPackaging: true };
    const p = priceForMargin(700, 300, 50, ch, s)!;
    const r = channelEconomics(p, 300, 50, ch, { ...s, roundingMode: "none" });
    expect(r.margin).toBeCloseTo(700, 1);
  });
});
