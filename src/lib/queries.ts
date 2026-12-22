import { cookies } from "next/headers";
import { db } from "./db";
import { allowedRestaurantIds, getSession } from "./auth";
import { RESTAURANT_COOKIE } from "./restaurant-cookie";

export async function ingredientCategories(): Promise<string[]> {
  const rows = await db.ingredient.findMany({
    where: { category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return rows.map((r) => r.category!).filter(Boolean);
}

/** Active restaurants the signed-in user may work with. */
export async function activeRestaurants() {
  const allowed = await allowedRestaurantIds(await getSession());
  return db.restaurant.findMany({ where: { active: true, ...(allowed ? { id: { in: allowed } } : {}) }, orderBy: { name: "asc" } });
}

/** Restaurant from ?restaurant=, else the one last picked in the header, else the first active one. */
export async function pickRestaurant(id: string | undefined) {
  const restaurants = await activeRestaurants();
  const saved = (await cookies()).get(RESTAURANT_COOKIE)?.value;
  const selected = restaurants.find((r) => r.id === id) ?? restaurants.find((r) => r.id === saved) ?? restaurants[0] ?? null;
  return { restaurants, selected };
}

export async function prepCategories(): Promise<string[]> {
  const rows = await db.prepItem.findMany({ where: { category: { not: null } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } });
  return rows.map((r) => r.category!);
}

export async function menuCategories(): Promise<string[]> {
  const rows = await db.menuItem.findMany({ where: { category: { not: null } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } });
  return rows.map((r) => r.category!);
}
