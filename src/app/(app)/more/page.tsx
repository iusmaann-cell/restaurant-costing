import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/PageHeader";
import { SignOut } from "@/components/SignOut";
import { pageRole } from "@/lib/auth";
import { bottomTabs, navFor } from "@/lib/nav";

/** Phone menu: every screen that has no tab of its own at the bottom. */
export default async function MorePage() {
  const s = await pageRole("pricer");
  const inBar = new Set(bottomTabs(s.role).map((t) => t.href));
  const sections = navFor(s.role)
    .map((x) => ({ ...x, tabs: x.tabs.filter((t) => !inBar.has(t.href)) }))
    .filter((x) => x.tabs.length > 0);
  return (
    <>
      <PageHeader title="More" subtitle={`Signed in as ${s.name}`} />
      <div className="max-w-xl space-y-5">
        {sections.map((x) => (
          <section key={x.label}>
            <h2 className="mb-2 text-sm h2 text-stone-500">{x.label}</h2>
            <ul className="overflow-hidden rounded-xl border border-stone-200 bg-white">
              {x.tabs.map((t) => (
                <li key={t.href} className="border-t border-stone-200 first:border-t-0">
                  <Link href={t.href} className="flex min-h-12 items-center justify-between pr-3 pl-4 font-medium">
                    {t.label}
                    <span className="text-stone-500"><Icon name="right" size={18} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <SignOut className="btn-secondary w-full" />
      </div>
    </>
  );
}
