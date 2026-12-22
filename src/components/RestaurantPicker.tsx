"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RESTAURANT_COOKIE } from "@/lib/restaurant-cookie";

const remember = (id: string) => {
  document.cookie = `${RESTAURANT_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`;
};

/** The one restaurant switcher, in the header. The choice is kept while moving between screens. */
export function RestaurantPicker({ restaurants, savedId }: { restaurants: { id: string; name: string }[]; savedId?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [saved, setSaved] = useState(savedId);
  const [pending, start] = useTransition();
  const known = (id: string | null | undefined) => restaurants.find((r) => r.id === id)?.id;
  const fromUrl = known(params.get("restaurant"));
  const selected = fromUrl ?? known(saved) ?? restaurants[0]?.id;

  // Opening a link to another restaurant switches to it for the next screens too.
  useEffect(() => {
    if (fromUrl && fromUrl !== saved) {
      remember(fromUrl);
      setSaved(fromUrl);
    }
  }, [fromUrl, saved]);

  if (restaurants.length === 0) return null;
  if (restaurants.length === 1) return <span className="text-[15px] font-semibold">{restaurants[0].name}</span>;
  return (
    <select
      aria-label="Restaurant"
      className="min-h-11 max-w-48 rounded-lg border-stone-300 bg-transparent text-[15px] font-bold text-emerald-700 disabled:opacity-60 md:border md:bg-white md:px-3 md:font-semibold md:text-ink"
      value={selected}
      disabled={pending}
      onChange={(e) => {
        const id = e.target.value;
        remember(id);
        setSaved(id);
        const p = new URLSearchParams(params);
        if (p.has("restaurant")) {
          p.set("restaurant", id);
          start(() => router.replace(`${path}?${p}`));
        } else start(() => router.refresh());
      }}
    >
      {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
}
