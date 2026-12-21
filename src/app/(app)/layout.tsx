import { Nav } from "@/components/Nav";
import { logout } from "@/actions/auth";
import { pageRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { owner: "Owner", manager: "Manager", pricer: "Price entry" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await pageRole("pricer");
  return (
    <div className="md:flex">
      <aside className="border-b border-stone-200 bg-white p-3 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0">
        <div className="mb-3 px-3 text-base font-semibold text-emerald-800">Restaurant Costing</div>
        <Nav role={session.role} />
        <div className="mt-4 flex items-center justify-between gap-2 px-3 md:block">
          <div className="text-xs text-stone-500">
            {session.name} · {ROLE_LABEL[session.role]}
          </div>
          <form action={logout} className="md:mt-1">
            <button className="text-sm text-stone-500 hover:text-stone-800">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
