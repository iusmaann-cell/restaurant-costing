"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Dashboard" },
  { href: "/restaurants", label: "Restaurants" },
  { href: "/pricing", label: "Menu pricing" },
  { href: "/menu", label: "Menu items" },
  { href: "/prep-items", label: "Prep items" },
  { href: "/ingredients", label: "Ingredients" },
  { href: "/prices", label: "Price entry" },
  { href: "/suppliers", label: "Suppliers" },
  { href: "/import", label: "Bulk upload" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`rounded-md px-3 py-2 text-sm whitespace-nowrap ${active ? "bg-emerald-50 font-medium text-emerald-800" : "text-stone-700 hover:bg-stone-100"}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
