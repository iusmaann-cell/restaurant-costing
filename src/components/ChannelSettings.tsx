"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveChannel } from "@/actions/channels";

type C = { id: string | null; name: string; markupPct: number; commissionPct: number; usesPackaging: boolean; active: boolean; sortOrder: number };

function Row({ c, onSaved }: { c: C; onSaved: () => void }) {
  const [v, setV] = useState({ ...c, markupPct: String(c.markupPct), commissionPct: String(c.commissionPct) });
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const set = (p: Partial<typeof v>) => (setV({ ...v, ...p }), setMsg({}));
  const save = () =>
    start(async () => {
      const r = await saveChannel(c.id, { ...v, markupPct: Number(v.markupPct) || 0, commissionPct: Number(v.commissionPct) || 0 });
      setMsg(r);
      if (r.ok) {
        if (!c.id) setV({ ...v, name: "", markupPct: "0", commissionPct: "0" });
        onSaved();
      }
    });
  return (
    <tr className={v.active ? "" : "text-stone-400"}>
      <td><input className="input py-1" value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder={c.id ? "" : "New channel, e.g. Foodpanda"} /></td>
      <td><input className="input w-24 py-1 text-right" inputMode="decimal" value={v.markupPct} onChange={(e) => set({ markupPct: e.target.value })} /></td>
      <td><input className="input w-24 py-1 text-right" inputMode="decimal" value={v.commissionPct} onChange={(e) => set({ commissionPct: e.target.value })} /></td>
      <td className="text-center"><input type="checkbox" checked={v.usesPackaging} onChange={(e) => set({ usesPackaging: e.target.checked })} /></td>
      <td className="text-center">{c.id && <input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} />}</td>
      <td className="whitespace-nowrap">
        <button className="btn-secondary py-1" onClick={save} disabled={pending}>{pending ? "Saving…" : c.id ? "Save" : "Add"}</button>
        {msg.error && <span className="ml-2 text-sm text-red-700">{msg.error}</span>}
        {msg.ok && <span className="ml-2 text-sm text-emerald-700">{msg.ok}</span>}
      </td>
    </tr>
  );
}

export function ChannelSettings({ channels }: { channels: C[] }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr><th>Channel</th><th>Markup %</th><th>Commission %</th><th className="text-center">Uses packaging</th><th className="text-center">Active</th><th></th></tr>
        </thead>
        <tbody>
          {channels.map((c) => <Row key={c.id} c={c} onSaved={() => router.refresh()} />)}
          <Row key={`new-${channels.length}`} c={{ id: null, name: "", markupPct: 0, commissionPct: 0, usesPackaging: true, active: true, sortOrder: channels.length }} onSaved={() => router.refresh()} />
        </tbody>
      </table>
    </div>
  );
}
