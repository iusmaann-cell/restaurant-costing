import type { IconName } from "@/components/Icon";
import type { Role } from "./session";

const RANK: Record<Role, number> = { pricer: 1, manager: 2, owner: 3 };

export type NavTab = { href: string; label: string; min: Role };
export type NavSection = { label: string; icon: IconName; tabs: NavTab[] };

const SECTIONS: NavSection[] = [
  { label: "Overview", icon: "home", tabs: [{ href: "/", label: "Overview", min: "manager" }, { href: "/alerts", label: "Alerts", min: "manager" }] },
  {
    label: "Pricing", icon: "tag",
    tabs: [{ href: "/pricing", label: "Menu prices", min: "manager" }, { href: "/channels", label: "Channels", min: "manager" }, { href: "/what-if", label: "What-if", min: "manager" }],
  },
  {
    label: "Menu", icon: "pot",
    tabs: [{ href: "/menu", label: "Dishes and deals", min: "manager" }, { href: "/modifiers", label: "Choices", min: "manager" }, { href: "/prep-items", label: "Prep items", min: "manager" }],
  },
  {
    label: "Ingredients", icon: "bag",
    tabs: [{ href: "/prices", label: "Price entry", min: "pricer" }, { href: "/ingredients", label: "All ingredients", min: "pricer" }, { href: "/suppliers", label: "Suppliers", min: "manager" }, { href: "/import", label: "Bulk upload", min: "pricer" }],
  },
  { label: "Insights", icon: "chart", tabs: [{ href: "/reports", label: "Reports", min: "manager" }, { href: "/menu-engineering", label: "Menu engineering", min: "manager" }] },
  { label: "Settings", icon: "gear", tabs: [{ href: "/restaurants", label: "Restaurants", min: "owner" }, { href: "/users", label: "Users", min: "owner" }, { href: "/account", label: "My account", min: "pricer" }] },
];

/** Sections and tabs this role may open. */
export function navFor(role: Role): NavSection[] {
  return SECTIONS.map((s) => ({ ...s, tabs: s.tabs.filter((t) => RANK[role] >= RANK[t.min]) })).filter((s) => s.tabs.length > 0);
}

export const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** The five (or fewer) tabs at the bottom of a phone. */
export function bottomTabs(role: Role): { href: string; label: string; icon: IconName; also?: string[] }[] {
  if (role === "pricer")
    return [
      { href: "/prices", label: "Enter prices", icon: "pen" },
      { href: "/ingredients", label: "Ingredients", icon: "bag" },
      { href: "/import", label: "Upload", icon: "upload" },
      { href: "/account", label: "Account", icon: "user" },
    ];
  return [
    { href: "/", label: "Home", icon: "home", also: ["/alerts"] },
    { href: "/pricing", label: "Pricing", icon: "tag", also: ["/channels", "/what-if"] },
    { href: "/prices", label: "Enter prices", icon: "pen" },
    { href: "/menu", label: "Menu", icon: "pot" },
    { href: "/more", label: "More", icon: "more", also: ["/modifiers", "/prep-items", "/ingredients", "/suppliers", "/import", "/reports", "/menu-engineering", "/restaurants", "/users", "/account"] },
  ];
}

/** Screens that are not about one restaurant, so the header picker is hidden. */
export const NO_PICKER = ["/alerts", "/suppliers", "/import", "/restaurants", "/users", "/account", "/more"];
