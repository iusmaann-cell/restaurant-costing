import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { canUseRestaurant } from "@/lib/auth";
import { addSheet, workbookResponse } from "@/lib/excel";
import { packLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Every price entry at one restaurant in the last N days, with the change from the previous price. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const restaurantId = url.searchParams.get("restaurant") ?? "";
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 365, 1), 3650);
  if (!(await canUseRestaurant("manager", restaurantId))) return new Response("Forbidden", { status: 403 });
  const restaurant = await db.restaurant.findUnique({ where: { id: restaurantId } });
  if (!restaurant) return new Response("Choose a restaurant", { status: 400 });
  const since = new Date(Date.now() - days * 86400_000);
  const prices = await db.ingredientPrice.findMany({
    where: { restaurantId },
    include: { ingredient: true, supplier: true },
    orderBy: [{ ingredientId: "asc" }, { effectiveDate: "asc" }, { createdAt: "asc" }],
  });
  const rows: Record<string, unknown>[] = [];
  let prev: (typeof prices)[number] | null = null;
  for (const p of prices) {
    const before = prev && prev.ingredientId === p.ingredientId ? Number(prev.price) : null;
    prev = p;
    if (p.effectiveDate < since) continue;
    const price = Number(p.price);
    rows.push({
      ingredient: p.ingredient.name, category: p.ingredient.category, pack: packLabel(p.ingredient), date: p.effectiveDate,
      price, previous: before, change: before ? Math.round(((price - before) / before) * 1000) / 10 : null,
      supplier: p.supplier?.name ?? null, notes: p.notes,
    });
  }
  const wb = new ExcelJS.Workbook();
  const ws = addSheet(
    wb,
    "Price history",
    [
      { header: "Ingredient", key: "ingredient", width: 28 }, { header: "Category", key: "category", width: 14 }, { header: "Pack", key: "pack", width: 18 },
      { header: "Effective Date", key: "date", width: 13 }, { header: `Price (${restaurant.currency})`, key: "price", width: 12 },
      { header: "Previous Price", key: "previous", width: 13 }, { header: "Change %", key: "change", width: 10 },
      { header: "Supplier", key: "supplier", width: 18 }, { header: "Notes", key: "notes", width: 24 },
    ],
    rows,
  );
  ws.getColumn("date").numFmt = "yyyy-mm-dd";
  return workbookResponse(wb, `price-history-${(restaurant.code ?? restaurant.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`);
}
