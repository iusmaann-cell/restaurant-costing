import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { ModifierGroupEditor } from "@/components/ModifierGroupEditor";
import { editorData } from "@/lib/recipe-pages";
import { groupInitial } from "@/lib/modifier-data";

export default async function ModifierGroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaurant?: string }> }) {
  const { id } = await params;
  const g = await db.modifierGroup.findUnique({
    where: { id },
    include: {
      options: { orderBy: { sortOrder: "asc" }, include: { lines: { orderBy: { sortOrder: "asc" } } } },
      menuItems: { include: { menuItem: { select: { name: true } } } },
    },
  });
  if (!g) notFound();
  const d = await editorData((await searchParams).restaurant);
  return (
    <>
      <PageHeader
        title={g.name}
        subtitle="Choice group"
      />
      <ModifierGroupEditor
        initial={groupInitial(g)}
        options={d.options}
        currency={d.costContext.currency}
        restaurantName={d.costContext.restaurantName}
        usedBy={g.menuItems.map((m) => m.menuItem.name)}
      />
    </>
  );
}
