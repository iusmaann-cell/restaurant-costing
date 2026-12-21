// Unit catalog and conversions. Every unit belongs to one dimension and has a
// factor to that dimension's base unit (g, ml, pcs). Conversions only happen
// within one dimension; weight <-> piece conversions arrive with recipes in
// phase 2.

export type Dimension = "weight" | "volume" | "count";

export const UNITS = {
  mg: { label: "Milligram", dimension: "weight", toBase: 0.001 },
  g: { label: "Gram", dimension: "weight", toBase: 1 },
  kg: { label: "Kilogram", dimension: "weight", toBase: 1000 },
  lb: { label: "Pound", dimension: "weight", toBase: 453.59237 },
  oz: { label: "Ounce", dimension: "weight", toBase: 28.349523125 },
  ml: { label: "Millilitre", dimension: "volume", toBase: 1 },
  l: { label: "Litre", dimension: "volume", toBase: 1000 },
  gal: { label: "Gallon (US)", dimension: "volume", toBase: 3785.411784 },
  pcs: { label: "Piece", dimension: "count", toBase: 1 },
  dozen: { label: "Dozen", dimension: "count", toBase: 12 },
} as const satisfies Record<string, { label: string; dimension: Dimension; toBase: number }>;

export type UnitCode = keyof typeof UNITS;
export const UNIT_CODES = Object.keys(UNITS) as UnitCode[];

const ALIASES: Record<string, UnitCode> = {
  gram: "g", grams: "g", gm: "g", gms: "g", gr: "g",
  kilo: "kg", kilogram: "kg", kilograms: "kg", kgs: "kg",
  milligram: "mg",
  pound: "lb", pounds: "lb", lbs: "lb",
  ounce: "oz", ounces: "oz",
  millilitre: "ml", milliliter: "ml", mls: "ml",
  litre: "l", liter: "l", litres: "l", liters: "l", ltr: "l", lt: "l",
  gallon: "gal", gallons: "gal",
  pc: "pcs", piece: "pcs", pieces: "pcs", nos: "pcs", no: "pcs", each: "pcs", unit: "pcs", units: "pcs",
  dz: "dozen", doz: "dozen",
};

/** Normalise user input like "KG", "Litre", "pieces" to a unit code, or null. */
export function parseUnit(input: unknown): UnitCode | null {
  if (input == null) return null;
  const s = String(input).trim().toLowerCase().replace(/\.$/, "");
  if (!s) return null;
  if (s in UNITS) return s as UnitCode;
  return ALIASES[s] ?? null;
}

export function isUnit(code: string): code is UnitCode {
  return code in UNITS;
}

export function sameDimension(a: string, b: string): boolean {
  return isUnit(a) && isUnit(b) && UNITS[a].dimension === UNITS[b].dimension;
}

/** Convert a quantity between two units of the same dimension. */
export function convert(qty: number, from: string, to: string): number {
  if (!isUnit(from) || !isUnit(to)) throw new Error(`Unknown unit ${from} or ${to}`);
  if (!sameDimension(from, to)) throw new Error(`Cannot convert ${from} to ${to}`);
  return (qty * UNITS[from].toBase) / UNITS[to].toBase;
}

export function unitsFor(dimension: Dimension): UnitCode[] {
  return UNIT_CODES.filter((u) => UNITS[u].dimension === dimension);
}
