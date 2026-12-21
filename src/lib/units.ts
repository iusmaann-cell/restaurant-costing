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

// ------------------------------------------------- item-specific conversions
//
// Some items need conversions between kinds of unit, e.g. a recipe that uses
// "2 pcs" of chicken bought by the kg, or "100 ml" of something bought by
// weight. Each ingredient / prep item can define:
//   - density: grams per millilitre (weight <-> volume), default 1 (water)
//   - piece:   what ONE piece (pcs) equals, e.g. 1.5 kg or 250 ml

export type Conversion = {
  density?: number | null; // g per ml
  pieceQty?: number | null;
  pieceUnit?: string | null;
};

const BASE: Record<Dimension, string> = { weight: "g", volume: "ml", count: "pcs" };

/** One piece expressed in the base unit of a non-count dimension, or null. */
function pieceIn(dimension: "weight" | "volume", conv: Conversion): number | null {
  const { pieceQty, pieceUnit } = conv;
  if (!(pieceQty && pieceQty > 0) || !pieceUnit || !isUnit(pieceUnit)) return null;
  const pDim = UNITS[pieceUnit].dimension;
  if (pDim === "count") return null;
  const base = pieceQty * UNITS[pieceUnit].toBase; // in g or ml
  if (pDim === dimension) return base;
  const density = conv.density && conv.density > 0 ? conv.density : 1;
  return pDim === "weight" ? base / density : base * density; // g -> ml, ml -> g
}

/** Moves a base quantity between dimensions; returns null when not possible. */
function crossBase(qtyBase: number, from: Dimension, to: Dimension, conv: Conversion): number | null {
  if (from === to) return qtyBase;
  const density = conv.density && conv.density > 0 ? conv.density : 1;
  if (from === "weight" && to === "volume") return qtyBase / density;
  if (from === "volume" && to === "weight") return qtyBase * density;
  if (from === "count") {
    const p = pieceIn(to as "weight" | "volume", conv);
    return p == null ? null : qtyBase * p;
  }
  // to === "count"
  const p = pieceIn(from as "weight" | "volume", conv);
  return p == null ? null : qtyBase / p;
}

/**
 * Converts a quantity using the item's own conversions when the units are of
 * different kinds. Returns null if the item has no conversion for that pair.
 */
export function convertWith(qty: number, from: string, to: string, conv: Conversion = {}): number | null {
  if (!isUnit(from) || !isUnit(to)) return null;
  const fd = UNITS[from].dimension;
  const td = UNITS[to].dimension;
  const base = crossBase(qty * UNITS[from].toBase, fd, td, conv);
  return base == null ? null : base / UNITS[to].toBase;
}

export function canConvert(from: string, to: string, conv: Conversion = {}): boolean {
  return convertWith(1, from, to, conv) != null;
}

/** Explains why two units can't be converted for an item. */
export function conversionHint(from: string, to: string): string {
  if (!isUnit(from) || !isUnit(to)) return `Unknown unit`;
  const dims = [UNITS[from].dimension, UNITS[to].dimension];
  if (dims.includes("count")) return `Set what 1 piece weighs (or holds) to convert between ${from} and ${to}`;
  return `Can't convert ${from} to ${to}`;
}

export { BASE as BASE_UNITS };
