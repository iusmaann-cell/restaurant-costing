import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantForm } from "@/components/RestaurantForm";
import { CategoryTargets } from "@/components/CategoryTargets";
import { menuCategories } from "@/lib/queries";

export default async function EditRestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await db.restaurant.findUnique({ where: { id }, include: { categoryTargets: true } });
  if (!r) notFound();
  const categories = [...new Set([...(await menuCategories()), ...r.categoryTargets.map((t) => t.category)])].sort();
  return (
    <>
      <PageHeader title={`Edit ${r.name}`} />
      <RestaurantForm restaurant={{ ...r, gstPercent: Number(r.gstPercent), targetFoodCostPct: Number(r.targetFoodCostPct), roundingStep: Number(r.roundingStep) }} />
      <CategoryTargets
        restaurantId={r.id}
        defaultTarget={Number(r.targetFoodCostPct)}
        categories={categories}
        targets={Object.fromEntries(r.categoryTargets.map((t) => [t.category, Number(t.targetFoodCostPct)]))}
      />
    </>
  );
}
