"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSalesPeriod } from "@/actions/sales";

export function DeletePeriodButton({ id, restaurantId }: { id: string; restaurantId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="text-sm text-stone-500 hover:text-red-700"
      disabled={pending}
      onClick={() => {
        if (!confirm("Delete this sales period?")) return;
        start(async () => {
          await deleteSalesPeriod(id);
          router.push(`/menu-engineering?restaurant=${restaurantId}`);
        });
      }}
    >
      {pending ? "Deleting…" : "Delete period"}
    </button>
  );
}
