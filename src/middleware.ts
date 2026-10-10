import { NextResponse, type NextRequest } from "next/server";

/**
 * Early redirect for admin pages without an admin cookie. Not a security boundary on its
 * own: every admin page and API validates the session in the database (ADR-027).
 */
export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin/login") return NextResponse.next();
  if (request.cookies.has("sd_admin")) return NextResponse.next();
  return NextResponse.redirect(new URL("/admin/login", request.url));
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
