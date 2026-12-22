"use client";

import { useState, useTransition } from "react";
import { saveUser } from "@/actions/users";

export type UserRow = { id: string; username: string; name: string; role: "owner" | "manager" | "pricer"; active: boolean; restaurantIds: string[] };
type R = { id: string; name: string };

const ROLES = [
  { v: "owner", label: "Owner", hint: "Everything, including restaurants and users" },
  { v: "manager", label: "Manager", hint: "Recipes, pricing, channels and reports for their restaurants" },
  { v: "pricer", label: "Price entry", hint: "Only enters ingredient prices for their restaurants" },
] as const;

export function UserEditor({ user, restaurants, onDone }: { user?: UserRow; restaurants: R[]; onDone?: () => void }) {
  const [username, setUsername] = useState(user?.username ?? "");
  const [name, setName] = useState(user?.name ?? "");
  const [role, setRole] = useState<UserRow["role"]>(user?.role ?? "pricer");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const [rids, setRids] = useState<string[]>(user?.restaurantIds ?? []);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      const r = await saveUser(user?.id ?? null, { username, name, role, active, password: password || undefined, restaurantIds: rids });
      setMsg(r);
      if (r.ok) {
        setPassword("");
        if (!user) {
          setUsername("");
          setName("");
          setRids([]);
        }
        onDone?.();
      }
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Username</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. ali" />
        </div>
        <div>
          <label className="label">Name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ali Raza" />
        </div>
        <div>
          <label className="label">{user ? "New password (leave blank to keep)" : "Password"}</label>
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label">Role</label>
        <div className="flex flex-wrap gap-4">
          {ROLES.map((r) => (
            <label key={r.v} className="flex items-start gap-2 text-sm">
              <input type="radio" name={`role-${user?.id ?? "new"}`} checked={role === r.v} onChange={() => setRole(r.v)} className="mt-1" />
              <span>
                {r.label}
                <span className="hint block">{r.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      {role !== "owner" && (
        <div>
          <label className="label">Restaurants</label>
          <div className="flex flex-wrap gap-4">
            {restaurants.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={rids.includes(r.id)} onChange={(e) => setRids(e.target.checked ? [...rids, r.id] : rids.filter((x) => x !== r.id))} />
                {r.name}
              </label>
            ))}
          </div>
        </div>
      )}
      {user && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active (can sign in)
        </label>
      )}
      <div className="flex items-center gap-3">
        <button className="btn" onClick={submit} disabled={pending}>
          {pending ? "Saving…" : user ? "Save user" : "Add user"}
        </button>
        {msg.error && <span className="text-sm text-red-700">{msg.error}</span>}
        {msg.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
      </div>
    </div>
  );
}

export function UserListRow({ user, restaurants }: { user: UserRow; restaurants: R[] }) {
  const [editing, setEditing] = useState(false);
  const names = user.role === "owner" ? "All" : user.restaurantIds.map((id) => restaurants.find((r) => r.id === id)?.name ?? "?").join(", ");
  if (editing)
    return (
      <tr>
        <td colSpan={5} className="bg-stone-50">
          <UserEditor user={user} restaurants={restaurants} onDone={() => setEditing(false)} />
          <button className="mt-2 text-sm text-stone-500" onClick={() => setEditing(false)}>Cancel</button>
        </td>
      </tr>
    );
  return (
    <tr className={user.active ? "" : "text-stone-400"}>
      <td className="font-medium">{user.name}{!user.active && " (inactive)"}</td>
      <td data-label="Username">{user.username}</td>
      <td data-label="Role">{ROLES.find((r) => r.v === user.role)?.label}</td>
      <td data-label="Restaurants">{names || "—"}</td>
      <td className="text-right"><button className="link" onClick={() => setEditing(true)}>Edit</button></td>
    </tr>
  );
}
