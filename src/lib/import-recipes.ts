// Bulk upload of prep items, menu items and their recipes from one workbook
// with three sheets: "Prep Items", "Menu Items" and "Recipes".
//
// - Prep and menu items are matched by Code (if given), else Name, and
//   created or updated.
// - For every item that appears on the Recipes sheet, its recipe is REPLACED
//   by the lines in the file. Items not on the Recipes sheet keep theirs.

import { db } from "./db";
import { pick, str, toNumber, type RawRow } from "./excel";
import type { Preview, PreviewRow, RowStatus } from "./import";
import { findCycle } from "./recipe-cost";
import { canConvert, conversionHint, isUnit, parseUnit, UNITS, type Conversion } from "./units";
import { ingredientConversion } from "./costing";
import { ingredientInput } from "./prices";
import { prepConversion } from "./recipe-data";

const lc = (s: string) => s.trim().toLowerCase();

type PrepOp = { key: string; id?: string; data: { name: string; code: string | null; category: string | null; yieldQty: number; yieldUnit: string; density: number; pieceQty: number | null; pieceUnit: string | null; notes: string | null } };
type MenuOp = { key: string; id?: string; data: { name: string; code: string | null; category: string | null; description: string | null }; restaurantIds: string[] | null };
type LineOp = { ingredientId: string | null; prepKey: string | null; quantity: number; unit: string; notes: string | null };
type RecipeOp = { owner: { kind: "menu" | "prep"; key: string }; lines: LineOp[] };

export type RecipePlan = { preview: Preview; preps: PrepOp[]; menus: MenuOp[]; recipes: RecipeOp[] };

export async function planRecipes(sheets: Map<string, RawRow[]>): Promise<RecipePlan> {
  const prepRows = sheets.get("prep items") ?? [];
  const menuRows = sheets.get("menu items") ?? [];
  const recipeRows = sheets.get("recipes") ?? [];
  const rows: PreviewRow[] = [];
  if (!prepRows.length && !menuRows.length && !recipeRows.length) {
    throw new Error('No data found. Use the recipes template: sheets "Prep Items", "Menu Items" and "Recipes".');
  }

  const [ingredients, dbPreps, dbMenus, restaurants] = await Promise.all([
    db.ingredient.findMany(),
    db.prepItem.findMany({ include: { lines: { orderBy: { sortOrder: "asc" } } } }),
    db.menuItem.findMany({ include: { lines: { orderBy: { sortOrder: "asc" } }, restaurants: true } }),
    db.restaurant.findMany({ where: { active: true } }),
  ]);

  // --- lookup tables (existing records keyed by id; file-only records by "new:<name>")
  type PrepInfo = { key: string; name: string; yieldUnit: string; conv: Conversion; existingId?: string };
  type MenuInfo = { key: string; name: string; existingId?: string };
  const prepsByName = new Map<string, PrepInfo>();
  const prepsByCode = new Map<string, PrepInfo>();
  for (const p of dbPreps) {
    const info = { key: p.id, name: p.name, yieldUnit: p.yieldUnit, conv: prepConversion(p), existingId: p.id };
    prepsByName.set(lc(p.name), info);
    if (p.code) prepsByCode.set(lc(p.code), info);
  }
  const menusByName = new Map<string, MenuInfo>();
  const menusByCode = new Map<string, MenuInfo>();
  for (const m of dbMenus) {
    const info = { key: m.id, name: m.name, existingId: m.id };
    menusByName.set(lc(m.name), info);
    if (m.code) menusByCode.set(lc(m.code), info);
  }
  const ingByKey = new Map<string, (typeof ingredients)[number]>();
  for (const i of ingredients) {
    ingByKey.set(lc(i.name), i);
    if (i.code) ingByKey.set(lc(i.code), i);
  }
  const restByKey = new Map<string, string>();
  for (const r of restaurants) {
    restByKey.set(lc(r.name), r.id);
    if (r.code) restByKey.set(lc(r.code), r.id);
  }

  // --- Prep Items sheet
  const preps: PrepOp[] = [];
  const seenPrep = new Map<string, number>();
  for (const r of prepRows) {
    const v = r.values;
    const name = str(pick(v, "name", "prep item", "prep name"));
    const code = str(pick(v, "code"))?.toUpperCase() ?? null;
    const category = str(pick(v, "category")) ?? null;
    const yq = toNumber(pick(v, "yield qty", "yield quantity", "batch yield", "yield"));
    const yuRaw = str(pick(v, "yield unit", "unit"));
    const yu = parseUnit(yuRaw);
    const notes = str(pick(v, "notes", "method")) ?? null;
    const dens = toNumber(pick(v, "density", "g per ml"));
    const pq = toNumber(pick(v, "piece size", "piece weight"));
    const puRaw = str(pick(v, "piece unit"));
    const pu = parseUnit(puRaw);
    const cells = ["Prep Items", name ?? "", `Batch makes ${yq ?? "?"} ${yuRaw ?? "?"}`];
    const errs: string[] = [];
    if (dens !== undefined && (Number.isNaN(dens) || dens <= 0)) errs.push("Density must be a number above zero");
    if (pq !== undefined && (Number.isNaN(pq) || pq <= 0)) errs.push("Piece Size must be a number above zero");
    if (pq !== undefined && (!pu || UNITS[pu].dimension === "count")) errs.push("Piece Unit must be a weight or volume unit, e.g. g");
    if (!name) errs.push("Name is required");
    if (yq === undefined || Number.isNaN(yq) || yq <= 0) errs.push("Yield Qty must be a number above zero");
    if (!yu) errs.push(yuRaw ? `Unknown yield unit "${yuRaw}"` : "Yield Unit is required");
    if (name) {
      const dup = seenPrep.get(lc(name));
      if (dup) errs.push(`Same name as row ${dup}`);
      seenPrep.set(lc(name), r.rowNumber);
    }
    const match = (code && prepsByCode.get(lc(code))) || (name ? prepsByName.get(lc(name)) : undefined);
    if (name && match?.existingId) {
      const other = prepsByName.get(lc(name));
      if (other?.existingId && other.existingId !== match.existingId) errs.push(`Name "${name}" belongs to another prep item`);
    }
    if (name && menusByName.has(lc(name)) && !match) errs.push(`"${name}" is already a menu item name. Use a different name for the prep item`);
    if (errs.length) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages: errs, cells });
      continue;
    }
    const data = { name: name!, code, category, yieldQty: yq!, yieldUnit: yu!, density: dens ?? 1, pieceQty: pq ?? null, pieceUnit: pq !== undefined ? pu : null, notes };
    const existing = match?.existingId ? dbPreps.find((p) => p.id === match.existingId) : undefined;
    let status: RowStatus = "new";
    const messages: string[] = [];
    if (existing) {
      const same = existing.name === data.name && (existing.code ?? null) === code && (existing.category ?? null) === category &&
        Number(existing.yieldQty) === data.yieldQty && existing.yieldUnit === data.yieldUnit && (existing.notes ?? null) === notes &&
        Number(existing.density) === data.density && (existing.pieceQty == null ? null : Number(existing.pieceQty)) === data.pieceQty && (existing.pieceUnit ?? null) === data.pieceUnit;
      status = same ? "unchanged" : "update";
      if (!canConvert(existing.yieldUnit, data.yieldUnit, data)) {
        rows.push({ rowNumber: r.rowNumber, status: "error", messages: [`Yield unit can't change from ${existing.yieldUnit} to ${data.yieldUnit}. ${conversionHint(existing.yieldUnit, data.yieldUnit)}`], cells });
        continue;
      }
    }
    const key = existing?.id ?? `new:${lc(data.name)}`;
    const info: PrepInfo = { key, name: data.name, yieldUnit: data.yieldUnit, conv: data, existingId: existing?.id };
    prepsByName.set(lc(data.name), info);
    if (code) prepsByCode.set(lc(code), info);
    if (status !== "unchanged") preps.push({ key, id: existing?.id, data });
    rows.push({ rowNumber: r.rowNumber, status, messages, cells });
  }

  // --- Menu Items sheet
  const menus: MenuOp[] = [];
  const seenMenu = new Map<string, number>();
  for (const r of menuRows) {
    const v = r.values;
    const name = str(pick(v, "name", "menu item", "item"));
    const code = str(pick(v, "code"))?.toUpperCase() ?? null;
    const category = str(pick(v, "category")) ?? null;
    const description = str(pick(v, "description", "notes")) ?? null;
    const restRaw = str(pick(v, "restaurants", "restaurant", "sold at", "branches"));
    const cells = ["Menu Items", name ?? "", [category, restRaw ? `Sold at: ${restRaw}` : ""].filter(Boolean).join(" · ")];
    const errs: string[] = [];
    if (!name) errs.push("Name is required");
    if (name) {
      const dup = seenMenu.get(lc(name));
      if (dup) errs.push(`Same name as row ${dup}`);
      seenMenu.set(lc(name), r.rowNumber);
    }
    let restaurantIds: string[] | null = null;
    if (restRaw && lc(restRaw) !== "all") {
      restaurantIds = [];
      for (const part of restRaw.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
        const id = restByKey.get(lc(part));
        if (id) restaurantIds.push(id);
        else errs.push(`Unknown restaurant "${part}"`);
      }
    } else if (restRaw) restaurantIds = restaurants.map((x) => x.id);
    const match = (code && menusByCode.get(lc(code))) || (name ? menusByName.get(lc(name)) : undefined);
    if (name && prepsByName.has(lc(name)) && !match) errs.push(`"${name}" is already a prep item name. Use a different name for the menu item`);
    if (errs.length) {
      rows.push({ rowNumber: r.rowNumber, status: "error", messages: errs, cells });
      continue;
    }
    const existing = match?.existingId ? dbMenus.find((m) => m.id === match.existingId) : undefined;
    const data = { name: name!, code, category, description };
    // New items with no Restaurants column are sold everywhere; existing ones keep their list.
    if (!existing && restaurantIds === null) restaurantIds = restaurants.map((x) => x.id);
    let status: RowStatus = "new";
    if (existing) {
      const currentIds = existing.restaurants.map((x) => x.restaurantId).sort().join();
      const sameRestaurants = restaurantIds === null || [...new Set(restaurantIds)].sort().join() === currentIds;
      if (sameRestaurants) restaurantIds = null;
      const same = existing.name === data.name && (existing.code ?? null) === code && (existing.category ?? null) === category && (existing.description ?? null) === description && sameRestaurants;
      status = same ? "unchanged" : "update";
    }
    const key = existing?.id ?? `new:${lc(data.name)}`;
    const info: MenuInfo = { key, name: data.name, existingId: existing?.id };
    menusByName.set(lc(data.name), info);
    if (code) menusByCode.set(lc(code), info);
    if (status !== "unchanged") menus.push({ key, id: existing?.id, data, restaurantIds });
    rows.push({ rowNumber: r.rowNumber, status, messages: [], cells });
  }

  // --- Recipes sheet
  type Pending = { row: RawRow; cells: string[]; line: LineOp };
  const groups = new Map<string, { owner: { kind: "menu" | "prep"; key: string; name: string; existingId?: string }; items: Pending[] }>();
  const recipeErrorRows: PreviewRow[] = [];
  for (const r of recipeRows) {
    const v = r.values;
    const itemName = str(pick(v, "item", "item name", "menu item", "parent", "recipe"));
    const itemType = str(pick(v, "item type", "type"))?.toLowerCase();
    const compName = str(pick(v, "component", "ingredient", "ingredient or prep", "component name"));
    const compType = str(pick(v, "component type"))?.toLowerCase();
    const qty = toNumber(pick(v, "quantity", "qty"));
    const unitRaw = str(pick(v, "unit", "uom"));
    const unit = parseUnit(unitRaw);
    const notes = str(pick(v, "notes", "note")) ?? null;
    const cells = ["Recipes", itemName ?? "", `${qty ?? "?"} ${unitRaw ?? "?"} ${compName ?? "?"}`];
    const errs: string[] = [];

    // Owner
    let owner: { kind: "menu" | "prep"; key: string; name: string; existingId?: string } | undefined;
    if (!itemName) errs.push("Item is required");
    else {
      const m = menusByName.get(lc(itemName)) ?? menusByCode.get(lc(itemName));
      const p = prepsByName.get(lc(itemName)) ?? prepsByCode.get(lc(itemName));
      const wantMenu = itemType?.startsWith("menu");
      const wantPrep = itemType?.startsWith("prep") || itemType?.startsWith("sub");
      if (wantMenu ? m : wantPrep ? p : m && !p ? m : p && !m ? p : undefined) {
        const o = (wantMenu ? m : wantPrep ? p : m ?? p)!;
        owner = { kind: (wantMenu || (!wantPrep && m)) ? "menu" : "prep", key: o.key, name: o.name, existingId: o.existingId };
      } else if (m && p) errs.push(`"${itemName}" is both a menu item and a prep item. Fill Item Type`);
      else errs.push(`Unknown item "${itemName}". Add it on the Menu Items or Prep Items sheet`);
    }

    // Component
    let line: LineOp | undefined;
    let comp: { unit: string; conv: Conversion } | null = null;
    if (!compName) errs.push("Component is required");
    else {
      const ing = ingByKey.get(lc(compName));
      const prep = prepsByName.get(lc(compName)) ?? prepsByCode.get(lc(compName));
      const wantIng = compType?.startsWith("ing");
      const wantPrep = compType?.startsWith("prep") || compType?.startsWith("sub");
      if (ing && (wantIng || (!wantPrep && !prep))) {
        line = { ingredientId: ing.id, prepKey: null, quantity: 0, unit: "", notes };
        comp = { unit: ing.recipeUnit, conv: ingredientConversion(ingredientInput(ing)) };
      } else if (prep && (wantPrep || !ing)) {
        line = { ingredientId: null, prepKey: prep.key, quantity: 0, unit: "", notes };
        comp = { unit: prep.yieldUnit, conv: prep.conv };
      } else if (ing && prep) errs.push(`"${compName}" is both an ingredient and a prep item. Fill Component Type`);
      else errs.push(`Unknown component "${compName}". Add it as an ingredient or prep item first`);
    }
    if (qty === undefined || Number.isNaN(qty) || qty <= 0) errs.push("Quantity must be a number above zero");
    if (!unit) errs.push(unitRaw ? `Unknown unit "${unitRaw}"` : "Unit is required");
    else if (comp && !canConvert(unit, comp.unit, comp.conv)) errs.push(`${compName}: ${conversionHint(unit, comp.unit)}`);
    if (owner && line?.prepKey && owner.kind === "prep" && line.prepKey === owner.key) errs.push("A prep item can't use itself");

    if (errs.length || !owner || !line) {
      recipeErrorRows.push({ rowNumber: r.rowNumber, status: "error", messages: errs, cells });
      continue;
    }
    line.quantity = qty!;
    line.unit = unit!;
    const gk = `${owner.kind}:${owner.key}`;
    const g = groups.get(gk) ?? { owner, items: [] };
    g.items.push({ row: r, cells, line });
    groups.set(gk, g);
  }

  // Cycle check across the combined graph (file recipes replace DB recipes).
  const graph = new Map<string, { name: string; lines: { prepId?: string | null }[] }>();
  for (const p of dbPreps) graph.set(p.id, { name: p.name, lines: p.lines.map((l) => ({ prepId: l.componentPrepId })) });
  for (const info of prepsByName.values()) if (!graph.has(info.key)) graph.set(info.key, { name: info.name, lines: [] });
  for (const g of groups.values()) if (g.owner.kind === "prep") graph.get(g.owner.key)!.lines = g.items.map((i) => ({ prepId: i.line.prepKey }));

  const recipes: RecipeOp[] = [];
  const recipeRowsOut: PreviewRow[] = [...recipeErrorRows];
  for (const g of groups.values()) {
    const cycle = g.owner.kind === "prep" ? findCycle(g.owner.key, graph.get(g.owner.key)!.lines, graph) : null;
    if (cycle) {
      g.items.forEach((i) => recipeRowsOut.push({ rowNumber: i.row.rowNumber, status: "error", messages: [`Circular recipe: ${cycle.join(" → ")}`], cells: i.cells }));
      continue;
    }
    const existingLines = g.owner.existingId
      ? (g.owner.kind === "menu" ? dbMenus.find((m) => m.id === g.owner.existingId)?.lines : dbPreps.find((p) => p.id === g.owner.existingId)?.lines) ?? []
      : [];
    const same =
      existingLines.length === g.items.length &&
      existingLines.every((el, idx) => {
        const nl = g.items[idx].line;
        return (el.ingredientId ?? null) === nl.ingredientId && (el.componentPrepId ?? null) === nl.prepKey && Number(el.quantity) === nl.quantity && el.unit === nl.unit && (el.notes ?? null) === nl.notes;
      });
    g.items.forEach((i, idx) =>
      recipeRowsOut.push({
        rowNumber: i.row.rowNumber,
        status: same ? "unchanged" : existingLines.length ? "update" : "new",
        messages: idx === 0 && !same && existingLines.length ? [`Replaces the current recipe of ${g.owner.name} (${existingLines.length} lines)`] : [],
        cells: i.cells,
      }),
    );
    if (!same) recipes.push({ owner: { kind: g.owner.kind, key: g.owner.key }, lines: g.items.map((i) => i.line) });
  }
  recipeRowsOut.sort((a, b) => a.rowNumber - b.rowNumber);
  rows.push(...recipeRowsOut);

  const counts = { new: 0, update: 0, unchanged: 0, skip: 0, error: 0 } as Record<RowStatus, number>;
  rows.forEach((r) => counts[r.status]++);
  return { preview: { kind: "recipes", columns: ["Sheet", "Item", "Details"], rows, counts }, preps, menus, recipes };
}

export async function applyRecipes(plan: RecipePlan) {
  let created = 0, updated = 0;
  await db.$transaction(async (tx) => {
    const keyToId = new Map<string, string>();
    // Make sure every prep referenced by key exists before lines are written.
    for (const p of plan.preps) {
      if (p.id) {
        await tx.prepItem.update({ where: { id: p.id }, data: p.data });
        keyToId.set(p.key, p.id);
        updated++;
      } else {
        const row = await tx.prepItem.create({ data: p.data });
        keyToId.set(p.key, row.id);
        created++;
      }
    }
    const menuKeyToId = new Map<string, string>();
    for (const m of plan.menus) {
      let id = m.id;
      if (id) {
        await tx.menuItem.update({ where: { id }, data: m.data });
        updated++;
      } else {
        id = (await tx.menuItem.create({ data: m.data })).id;
        created++;
      }
      menuKeyToId.set(m.key, id);
      if (m.restaurantIds) {
        await tx.menuItemRestaurant.deleteMany({ where: { menuItemId: id } });
        if (m.restaurantIds.length) await tx.menuItemRestaurant.createMany({ data: m.restaurantIds.map((restaurantId) => ({ menuItemId: id!, restaurantId })) });
      }
    }
    const prepId = (key: string) => keyToId.get(key) ?? key; // existing ids are their own key
    const menuId = (key: string) => menuKeyToId.get(key) ?? key;
    for (const r of plan.recipes) {
      const ownerId = r.owner.kind === "menu" ? menuId(r.owner.key) : prepId(r.owner.key);
      if (ownerId.startsWith("new:")) throw new Error(`Could not resolve ${r.owner.key}`);
      const where = r.owner.kind === "menu" ? { menuItemId: ownerId } : { prepItemId: ownerId };
      await tx.recipeLine.deleteMany({ where });
      await tx.recipeLine.createMany({
        data: r.lines.map((l, i) => ({
          ...where,
          ingredientId: l.ingredientId,
          componentPrepId: l.prepKey ? prepId(l.prepKey) : null,
          quantity: l.quantity,
          unit: l.unit,
          notes: l.notes,
          sortOrder: i,
        })),
      });
      updated++;
    }
  }, { timeout: 120_000 });
  return { created, updated };
}
