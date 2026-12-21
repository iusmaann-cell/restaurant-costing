"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function RestaurantPicker({ restaurants, selectedId }: { restaurants: { id: string; name: string }[]; selectedId?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  return (
    <select
      className="input w-auto"
      value={selectedId}
      onChange={(e) => {
        const p = new URLSearchParams(params);
        p.set("restaurant", e.target.value);
        router.push(`${path}?${p.toString()}`);
      }}
    >
      {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
}
