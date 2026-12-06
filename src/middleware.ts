import { type NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "session"; // keep in sync with src/modules/identity/session-cookie.ts
const PROTECTED = ["/dashboard", "/admin", "/profile"];

/**
 * Optimistic gate only: sends visitors without a session cookie to /login early.
 * The real check (session validity, roles) happens in requireUser/requireRole on the server.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isProtected && !req.cookies.has(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Lets server guards build a ?next= link back to the requested page.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname + search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
