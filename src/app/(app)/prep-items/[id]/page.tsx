import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { RecipeEditor } from "@/components/RecipeEditor";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { editorData, lineKey } from "@/lib/recipe-pages";
import { prepCategories } from "@/lib/queries";

export default async function PrepPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaurant?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const prep = await db.prepItem.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: "asc" } },
      usedIn: { include: { menuItem: true, prepItem: true } },
    },
  });
  if (!prep) notFound();
  const d = await editorData(sp.restaurant);
  const usedIn = [...new Map(prep.usedIn.map((u) => [u.menuItemId ?? u.prepItemId, u])).values()];
  return (
    <>
      <PageHeader
        title={prep.name}
        subtitle="Prep item"
        actions={d.restaurants.length > 1 && <Suspense><RestaurantPicker restaurants={d.restaurants} selectedId={d.selected?.id} /></Suspense>}
      />
      <RecipeEditor
        key={prep.updatedAt.toISOString()}
        kind="prep"
        initial={{
          id: prep.id, name: prep.name, code: prep.code ?? "", category: prep.category ?? "", notes: prep.notes ?? "", active: prep.active,
          yieldQty: String(Number(prep.yieldQty)), yieldUnit: prep.yieldUnit,
          density: String(Number(prep.density)), pieceQty: prep.pieceQty == null ? "" : String(Number(prep.pieceQty)), pieceUnit: prep.pieceUnit ?? "g",
          lines: prep.lines.map((l) => ({ componentKey: lineKey(l), quantity: Number(l.quantity), unit: l.unit, notes: l.notes })),
        }}
        options={d.options}
        categories={await prepCategories()}
        restaurants={d.restaurants}
        costContext={d.costContext}
      />
      <section className="card mt-6">
        <h2 className="mb-2 font-semibold">Used in</h2>
        {usedIn.length === 0 ? (
          <p className="text-sm text-stone-500">Not used in any recipe yet.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {usedIn.map((u) =>
              u.menuItem ? (
                <li key={u.id}><Link className="link" href={`/menu/${u.menuItem.id}`}>{u.menuItem.name}</Link> <span className="text-stone-400">menu item</span></li>
              ) : (
                <li key={u.id}><Link className="link" href={`/prep-items/${u.prepItem!.id}`}>{u.prepItem!.name}</Link> <span className="text-stone-400">prep item</span></li>
              ),
            )}
          </ul>
        )}
      </section>
    </>
  );
}
