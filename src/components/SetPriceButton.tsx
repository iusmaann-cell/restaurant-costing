"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SetPriceDialog, type PriceableItem } from "./SetPriceDialog";
import type { PriceSettings } from "@/lib/pricing";

export function SetPriceButton(props: { item: PriceableItem; restaurantId: string; currency: string; settings: PriceSettings; today: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button type="button" className={props.className ?? "btn"} onClick={() => setOpen(true)}>{props.item.price == null ? "Set price" : "Change price"}</button>
      {open && <SetPriceDialog {...props} onClose={() => setOpen(false)} onSaved={() => router.refresh()} />}
    </>
  );
}
