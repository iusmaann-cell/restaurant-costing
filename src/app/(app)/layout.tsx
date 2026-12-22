import { Suspense } from "react";
import { cookies } from "next/headers";
import { BottomNav, Sidebar, TopBar } from "@/components/Shell";
import { RestaurantPicker } from "@/components/RestaurantPicker";
import { SignOut } from "@/components/SignOut";
import { pageRole } from "@/lib/auth";
import { activeRestaurants } from "@/lib/queries";
import { RESTAURANT_COOKIE } from "@/lib/restaurant-cookie";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { owner: "Owner", manager: "Manager", pricer: "Price entry" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await pageRole("pricer");
  const restaurants = (await activeRestaurants()).map((r) => ({ id: r.id, name: r.name }));
  const savedId = (await cookies()).get(RESTAURANT_COOKIE)?.value;
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "Asia/Karachi" });
  return (
    <div className="md:flex">
      <Sidebar role={session.role}>
        <div className="font-medium text-white">{session.name}</div>
        <div>{ROLE_LABEL[session.role]}</div>
        <SignOut className="mt-1 min-h-11 hover:text-white" />
      </Sidebar>
      <div className="min-w-0 flex-1">
        <TopBar
          role={session.role}
          today={today}
          picker={<Suspense><RestaurantPicker restaurants={restaurants} savedId={savedId} /></Suspense>}
        />
        <main className="max-w-7xl p-4 pb-28 md:p-8">{children}</main>
      </div>
      <BottomNav role={session.role} />
    </div>
  );
}
