import { loadCosting } from "./recipe-data";
import { activeRestaurants, pickRestaurant } from "./queries";

/** Shared data for the prep item and menu item editor pages. */
export async function editorData(restaurantParam: string | undefined) {
  const { selected } = await pickRestaurant(restaurantParam);
  const [{ options }, restaurants] = await Promise.all([loadCosting(selected?.id ?? null), activeRestaurants()]);
  return {
    selected,
    options,
    restaurants: restaurants.map((r) => ({ id: r.id, name: r.name })),
    costContext: { restaurantName: selected?.name ?? null, currency: selected?.currency ?? "PKR" },
  };
}

export const lineKey = (l: { ingredientId: string | null; componentPrepId: string | null }) =>
  l.ingredientId ? `i:${l.ingredientId}` : `p:${l.componentPrepId}`;
