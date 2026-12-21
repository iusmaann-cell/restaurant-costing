import { NextResponse, type NextRequest } from "next/server";
import { pricerMayOpen, SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const s = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  const url = req.nextUrl.clone();
  url.search = "";
  if (!s) {
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  // Price-entry users only reach the price screens. Server actions check roles too.
  if (s.role === "pricer" && !pricerMayOpen(req.nextUrl.pathname)) {
    if (req.nextUrl.pathname.startsWith("/api/")) return new NextResponse("Forbidden", { status: 403 });
    url.pathname = "/prices";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/health|_next/static|_next/image|favicon.ico).*)"],
};
