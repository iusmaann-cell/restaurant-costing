import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { addSheet, workbookResponse } from "@/lib/excel";
import { loadCosting } from "@/lib/recipe-data";
import { UNITS } from "@/lib/units";

export const dynamic = "force-dynamic";

/** Cost sheet for one restaurant: menu item costs, a line-by-line breakdown, and prep item costs. */
export async function GET(req: Request) {
  const restaurantId = new URL(req.url).searchParams.get("restaurant");
  const restaurant = restaurantId ? await db.restaurant.findUnique({ where: { id: restaurantId } }) : null;
  if (!restaurant) return new Response("Choose a restaurant", { status: 400 });
  const [{ coster, preps }, menus] = await Promise.all([
    loadCosting(restaurant.id),
    db.menuItem.findMany({
      where: { restaurants: { some: { restaurantId: restaurant.id } } },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
  ]);
  const toLines = (ls: { ingredientId: string | null; componentPrepId: string | null; quantity: unknown; unit: string }[]) =>
    ls.map((l) => ({ ingredientId: l.ingredientId, prepId: l.componentPrepId, quantity: Number(l.quantity), unit: l.unit }));
  const results = menus.map((m) => ({ m, r: coster.costLines(toLines(m.lines)) }));

  const wb = new ExcelJS.Workbook();
  const cur = restaurant.currency;
  const s1 = addSheet(
    wb,
    "Menu costs",
    [
      { header: "Menu Item", key: "name", width: 32 }, { header: "Code", key: "code", width: 10 }, { header: "Category", key: "category", width: 16 },
      { header: `Cost (${cur})`, key: "cost", width: 12 }, { header: "Complete", key: "complete", width: 10 }, { header: "Missing prices / problems", key: "issues", width: 50 },
    ],
    results.map(({ m, r }) => ({
      name: m.name, code: m.code, category: m.category, cost: Math.round(r.total * 100) / 100,
      complete: r.complete && m.lines.length ? "Yes" : "No",
      issues: [m.lines.length ? "" : "No recipe", r.missing.length ? `No price: ${r.missing.join(", ")}` : "", ...r.errors].filter(Boolean).join("; "),
    })),
  );
  s1.getColumn("cost").numFmt = "#,##0.00";
  const s2 = addSheet(
    wb,
    "Breakdown",
    [
      { header: "Menu Item", key: "item", width: 32 }, { header: "Component", key: "component", width: 28 }, { header: "Type", key: "type", width: 11 },
      { header: "Quantity", key: "qty", width: 10 }, { header: "Unit", key: "unit", width: 7 }, { header: `Cost (${cur})`, key: "cost", width: 12 }, { header: "Share %", key: "share", width: 9 },
    ],
    results.flatMap(({ m, r }) =>
      r.lines.map((l) => ({
        item: m.name, component: l.name, type: l.kind === "prep" ? "Prep" : "Ingredient", qty: l.quantity, unit: l.unit,
        cost: l.cost == null ? null : Math.round(l.cost * 100) / 100,
        share: l.cost != null && r.total > 0 ? Math.round((l.cost / r.total) * 1000) / 10 : null,
      })),
    ),
  );
  s2.getColumn("cost").numFmt = "#,##0.00";
  const s3 = addSheet(
    wb,
    "Prep items",
    [
      { header: "Prep Item", key: "name", width: 30 }, { header: "Batch Yield", key: "yield", width: 14 }, { header: `Batch Cost (${cur})`, key: "batch", width: 16 },
      { header: "Cost per Unit", key: "per", width: 14 }, { header: "Unit", key: "unit", width: 7 }, { header: "Complete", key: "complete", width: 10 },
    ],
    preps.map((p) => {
      const r = coster.costLines(toLines(p.lines));
      const c = coster.prepCost(p.id);
      const yu = UNITS[p.yieldUnit as keyof typeof UNITS];
      return {
        name: p.name, yield: `${Number(p.yieldQty)} ${p.yieldUnit}`, batch: Math.round(r.total * 100) / 100,
        per: c.costPerBase != null && yu ? c.costPerBase * yu.toBase : null, unit: p.yieldUnit, complete: r.complete ? "Yes" : "No",
      };
    }),
  );
  s3.getColumn("batch").numFmt = "#,##0.00";
  s3.getColumn("per").numFmt = "#,##0.0000";
  const slug = (restaurant.code ?? restaurant.name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return workbookResponse(wb, `menu-costs-${slug}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
