import { NextResponse, type NextRequest } from "next/server";

// Quick first check: no login cookie -> send to the login page.
// The real check (is the session valid?) happens in every page and action
// through getCurrentBusiness().
const COOKIE = "pulse_session";

export function proxy(request: NextRequest) {
  if (request.cookies.get(COOKIE)?.value) return NextResponse.next();
  const url = new URL("/login", request.url);
  const path = request.nextUrl.pathname + request.nextUrl.search;
  if (path !== "/") url.searchParams.set("next", path);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the login page and Next.js's own files.
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico).*)"],
};
