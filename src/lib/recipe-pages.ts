import { loadCosting } from "./recipe-data";
import { pickRestaurant } from "./queries";
import { db } from "./db";

/** Shared data for the prep item and menu item editor pages. */
export async function editorData(restaurantParam: string | undefined) {
  const { selected } = await pickRestaurant(restaurantParam);
  const [{ options }, restaurants, groups] = await Promise.all([
    loadCosting(selected?.id ?? null),
    db.restaurant.findMany({ where: { active: true }, orderBy: { name: "asc" } }), // all: a recipe is shared
    db.modifierGroup.findMany({ orderBy: { name: "asc" }, include: { options: { orderBy: { sortOrder: "asc" }, select: { name: true } } } }),
  ]);
  return {
    selected,
    options,
    restaurants: restaurants.map((r) => ({ id: r.id, name: r.name })),
    modifierGroups: groups.map((g) => ({ id: g.id, name: g.name, options: g.options.map((o) => o.name).join(", ") })),
    costContext: { restaurantName: selected?.name ?? null, currency: selected?.currency ?? "PKR" },
  };
}

export { lineKey } from "./recipe-data";
