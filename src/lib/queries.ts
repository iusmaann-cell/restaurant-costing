import { db } from "./db";

export async function ingredientCategories(): Promise<string[]> {
  const rows = await db.ingredient.findMany({
    where: { category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return rows.map((r) => r.category!).filter(Boolean);
}

export async function activeRestaurants() {
  return db.restaurant.findMany({ where: { active: true }, orderBy: { name: "asc" } });
}

/** Restaurant from ?restaurant=, or the first active one. */
export async function pickRestaurant(id: string | undefined) {
  const restaurants = await activeRestaurants();
  const selected = restaurants.find((r) => r.id === id) ?? restaurants[0] ?? null;
  return { restaurants, selected };
}
