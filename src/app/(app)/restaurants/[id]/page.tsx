import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RestaurantForm } from "@/components/RestaurantForm";

export default async function EditRestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await db.restaurant.findUnique({ where: { id } });
  if (!r) notFound();
  return (
    <>
      <PageHeader title={`Edit ${r.name}`} />
      <RestaurantForm restaurant={{ ...r, gstPercent: Number(r.gstPercent), targetFoodCostPct: Number(r.targetFoodCostPct) }} />
    </>
  );
}
