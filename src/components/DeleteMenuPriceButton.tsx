"use client";

import { useState, useTransition } from "react";
import { deleteMenuPrice } from "@/actions/pricing";

export function DeleteMenuPriceButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming) return <button className="text-xs text-stone-400 hover:text-red-700" onClick={() => setConfirming(true)}>Delete</button>;
  return (
    <span className="text-xs whitespace-nowrap">
      <button className="text-red-700" disabled={pending} onClick={() => start(() => deleteMenuPrice(id))}>{pending ? "…" : "Confirm"}</button>
      <button className="ml-2 text-stone-500" onClick={() => setConfirming(false)}>Cancel</button>
    </span>
  );
}
