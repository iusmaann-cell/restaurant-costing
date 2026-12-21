"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Role = "owner" | "manager" | "pricer";
const RANK: Record<Role, number> = { pricer: 1, manager: 2, owner: 3 };

const sections: { title?: string; items: { href: string; label: string; min: Role }[] }[] = [
  {
    items: [
      { href: "/", label: "Dashboard", min: "manager" },
      { href: "/alerts", label: "Alerts", min: "manager" },
    ],
  },
  {
    title: "Pricing",
    items: [
      { href: "/pricing", label: "Menu pricing", min: "manager" },
      { href: "/channels", label: "Channels", min: "manager" },
      { href: "/what-if", label: "What-if", min: "manager" },
    ],
  },
  {
    title: "Recipes",
    items: [
      { href: "/menu", label: "Menu items & combos", min: "manager" },
      { href: "/modifiers", label: "Choices", min: "manager" },
      { href: "/prep-items", label: "Prep items", min: "manager" },
    ],
  },
  {
    title: "Ingredients",
    items: [
      { href: "/ingredients", label: "Ingredients", min: "pricer" },
      { href: "/prices", label: "Price entry", min: "pricer" },
      { href: "/suppliers", label: "Suppliers", min: "manager" },
      { href: "/import", label: "Bulk upload", min: "pricer" },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/reports", label: "Reports", min: "manager" },
      { href: "/menu-engineering", label: "Menu engineering", min: "manager" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/restaurants", label: "Restaurants", min: "owner" },
      { href: "/users", label: "Users", min: "owner" },
      { href: "/account", label: "My account", min: "pricer" },
    ],
  },
];

export function Nav({ role }: { role: Role }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
      {sections.map((s, i) => {
        const items = s.items.filter((it) => RANK[role] >= RANK[it.min]);
        if (!items.length) return null;
        return (
          <div key={i} className="flex gap-1 md:mb-2 md:flex-col md:gap-0.5">
            {s.title && <div className="hidden px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-stone-400 uppercase md:block">{s.title}</div>}
            {items.map((it) => {
              const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  className={`rounded-md px-3 py-1.5 text-sm whitespace-nowrap ${active ? "bg-emerald-50 font-medium text-emerald-800" : "text-stone-700 hover:bg-stone-100"}`}
                >
                  {it.label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
