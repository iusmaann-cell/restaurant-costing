import { db } from "./db";
import { ingredientCost, pctChange, type IngredientCostInput } from "./costing";

export type CurrentPrice = {
  ingredientId: string;
  price: number;
  effectiveDate: Date;
  supplierName: string | null;
  previousPrice: number | null;
  changePct: number | null;
};

/**
 * Latest and previous price for every ingredient at one restaurant.
 * Uses DISTINCT ON-style ranking in SQL so it stays fast as history grows.
 */
export async function currentPrices(restaurantId: string): Promise<Map<string, CurrentPrice>> {
  const rows = await db.$queryRaw<
    { ingredientId: string; price: string; effectiveDate: Date; supplierName: string | null; rn: bigint }[]
  >`
    SELECT "ingredientId", price::text AS price, "effectiveDate", "supplierName", rn FROM (
      SELECT p."ingredientId", p.price, p."effectiveDate", s.name AS "supplierName",
             ROW_NUMBER() OVER (PARTITION BY p."ingredientId" ORDER BY p."effectiveDate" DESC, p."createdAt" DESC) AS rn
      FROM "IngredientPrice" p
      LEFT JOIN "Supplier" s ON s.id = p."supplierId"
      WHERE p."restaurantId" = ${restaurantId}
    ) ranked WHERE rn <= 2
    ORDER BY "ingredientId", rn`;

  const map = new Map<string, CurrentPrice>();
  for (const r of rows) {
    const price = Number(r.price);
    if (Number(r.rn) === 1) {
      map.set(r.ingredientId, {
        ingredientId: r.ingredientId,
        price,
        effectiveDate: r.effectiveDate,
        supplierName: r.supplierName,
        previousPrice: null,
        changePct: null,
      });
    } else {
      const cur = map.get(r.ingredientId);
      if (cur) {
        cur.previousPrice = price;
        cur.changePct = pctChange(cur.price, price);
      }
    }
  }
  return map;
}

type IngredientRow = {
  packCount?: unknown; packSize: unknown; packUnit: string; recipeUnit: string; yieldPct: unknown;
  density?: unknown; pieceQty?: unknown; pieceUnit?: string | null;
};

/** Plain-number pack/conversion fields from a Prisma ingredient row. */
export function ingredientInput(ing: IngredientRow): IngredientCostInput {
  return {
    packCount: ing.packCount == null ? 1 : Number(ing.packCount),
    packSize: Number(ing.packSize),
    packUnit: ing.packUnit,
    recipeUnit: ing.recipeUnit,
    yieldPct: Number(ing.yieldPct),
    density: ing.density == null ? 1 : Number(ing.density),
    pieceQty: ing.pieceQty == null ? null : Number(ing.pieceQty),
    pieceUnit: ing.pieceUnit ?? null,
  };
}

export function costFor(price: number | undefined, ing: IngredientRow) {
  if (price == null) return null;
  try {
    return ingredientCost(price, ingredientInput(ing));
  } catch {
    return null;
  }
}

/** Parses "YYYY-MM-DD" (or a Date) into a UTC midnight Date for @db.Date columns. */
export function toDateOnly(v: string | Date | undefined | null): Date {
  if (!v) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const d = typeof v === "string" ? new Date(v.length === 10 ? `${v}T00:00:00Z` : v) : v;
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
