import { Nav } from "@/components/Nav";
import { logout } from "@/actions/auth";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="md:flex">
      <aside className="border-b border-stone-200 bg-white p-3 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-r md:border-b-0">
        <div className="mb-3 px-3 text-base font-semibold text-emerald-800">Restaurant Costing</div>
        <Nav />
        <form action={logout} className="mt-4 hidden px-3 md:block">
          <button className="text-sm text-stone-500 hover:text-stone-800">Sign out</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
