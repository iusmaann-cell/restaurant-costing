// Sample data for local development: `npm run seed`
import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const r = await db.restaurant.upsert({
    where: { name: "Sample Restaurant" },
    update: {},
    create: { name: "Sample Restaurant", code: "SMP", city: "Lahore", gstPercent: 16, targetFoodCostPct: 30 },
  });
  const items = [
    { name: "Chicken whole", category: "Meat", purchaseUnit: "kg", packSize: 1, packUnit: "kg", recipeUnit: "g", yieldPct: 70, price: 750 },
    { name: "Flour (Maida)", category: "Dry goods", purchaseUnit: "Bag", packSize: 25, packUnit: "kg", recipeUnit: "g", yieldPct: 100, price: 4800 },
    { name: "Cooking oil", category: "Oil", purchaseUnit: "Tin", packSize: 16, packUnit: "l", recipeUnit: "ml", yieldPct: 100, price: 8200 },
    { name: "Eggs", category: "Dairy", purchaseUnit: "Tray", packSize: 30, packUnit: "pcs", recipeUnit: "pcs", yieldPct: 100, price: 1000 },
  ];
  for (const { price, ...i } of items) {
    const ing = await db.ingredient.upsert({ where: { name: i.name }, update: {}, create: i });
    const has = await db.ingredientPrice.count({ where: { restaurantId: r.id, ingredientId: ing.id } });
    if (!has) await db.ingredientPrice.create({ data: { restaurantId: r.id, ingredientId: ing.id, price, effectiveDate: new Date() } });
  }
}

main().finally(() => db.$disconnect());
