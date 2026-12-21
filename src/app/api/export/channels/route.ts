import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { canUseRestaurant } from "@/lib/auth";
import { addSheet, workbookResponse } from "@/lib/excel";
import { loadChannelView } from "@/lib/channel-data";

export const dynamic = "force-dynamic";

const r2 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 100) / 100);

/** Channel profitability for one restaurant: one row per item and channel. */
export async function GET(req: Request) {
  const restaurantId = new URL(req.url).searchParams.get("restaurant") ?? "";
  if (!(await canUseRestaurant("manager", restaurantId))) return new Response("Forbidden", { status: 403 });
  const restaurant = await db.restaurant.findUnique({ where: { id: restaurantId } });
  if (!restaurant) return new Response("Choose a restaurant", { status: 400 });
  const { channels, items } = await loadChannelView(restaurant);
  const cur = restaurant.currency;
  const wb = new ExcelJS.Workbook();
  const ws = addSheet(
    wb,
    "Channel profit",
    [
      { header: "Menu Item", key: "item", width: 30 }, { header: "Category", key: "category", width: 16 }, { header: "Channel", key: "channel", width: 16 },
      { header: `Price (${cur})`, key: "price", width: 12 }, { header: "Price ex GST", key: "net", width: 12 }, { header: "Commission", key: "commission", width: 12 },
      { header: "Food Cost", key: "food", width: 11 }, { header: "Packaging", key: "pack", width: 11 }, { header: "Margin", key: "margin", width: 11 },
      { header: "Margin %", key: "marginPct", width: 10 }, { header: "Price to Match Base Margin", key: "match", width: 16 },
    ],
    items.flatMap((i) =>
      i.byChannel.map((r, k) => ({
        item: i.name, category: i.category, channel: channels[k].name,
        price: r2(r.price), net: r2(r.net), commission: r2(r.commission), food: r2(r.foodCost), pack: r2(r.packagingCost),
        margin: r2(r.margin), marginPct: r2(r.marginPct), match: r2(r.matchPrice),
      })),
    ),
  );
  for (const k of ["price", "net", "commission", "food", "pack", "margin", "match"]) ws.getColumn(k).numFmt = "#,##0.00";
  return workbookResponse(wb, `channel-profit-${restaurant.name}.xlsx`);
}
