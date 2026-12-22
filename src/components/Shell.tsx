"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { bottomTabs, isActive, navFor, NO_PICKER } from "@/lib/nav";
import type { Role } from "@/lib/session";
import { Icon } from "./Icon";

export function Sidebar({ role, children }: { role: Role; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <aside className="hidden w-52 shrink-0 flex-col gap-6 overflow-y-auto bg-pine px-4 py-6 text-white md:sticky md:top-0 md:flex md:h-screen print:hidden">
      <div className="px-3 text-[19px] font-extrabold">Costing</div>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {navFor(role).map((s) => {
          const on = s.tabs.some((t) => isActive(path, t.href));
          return (
            <Link
              key={s.label}
              href={s.tabs[0].href}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] ${on ? "bg-pine-soft font-semibold text-white" : "font-medium text-pine-text hover:text-white"}`}
            >
              <Icon name={s.icon} />
              {s.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto px-3 text-sm text-pine-text">{children}</div>
    </aside>
  );
}

export function TopBar({ role, today, picker }: { role: Role; today: string; picker: React.ReactNode }) {
  const path = usePathname();
  const section = navFor(role).find((s) => s.tabs.some((t) => isActive(path, t.href)));
  const showPicker = !NO_PICKER.some((p) => isActive(path, p));
  return (
    <header className="flex min-h-15 items-center justify-between gap-4 px-4 pt-2 md:border-b md:border-stone-200 md:bg-white md:px-8 md:py-2 print:hidden">
      <span className="text-[15px] text-stone-500 md:hidden">{path === "/" ? today : (section?.label ?? "Costing")}</span>
      <nav aria-label={section ? `${section.label} sections` : "Sections"} className="hidden flex-wrap gap-x-7 md:flex">
        {section?.tabs.map((t) => {
          const on = isActive(path, t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={`inline-flex min-h-11 items-center text-[15px] ${on ? "font-bold text-ink shadow-[inset_0_-3px_0_var(--color-emerald-700)]" : "font-medium text-stone-500 hover:text-ink"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <div className="flex min-h-11 items-center">{showPicker && picker}</div>
    </header>
  );
}

export function BottomNav({ role }: { role: Role }) {
  const path = usePathname();
  const tabs = bottomTabs(role);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-stone-200 bg-white px-1 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden print:hidden"
    >
      {tabs.map((t) => {
        const on = isActive(path, t.href) || (t.also ?? []).some((a) => isActive(path, a));
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs whitespace-nowrap ${on ? "font-bold text-emerald-700" : "font-medium text-stone-500"}`}
          >
            <Icon name={t.icon} size={24} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
