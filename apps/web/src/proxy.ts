import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE = /^(__Secure-)?better-auth\.session_token$/;

export function proxy(request: NextRequest) {
  const hasSession = request.cookies.getAll().some((cookie) => SESSION_COOKIE.test(cookie.name));
  if (hasSession) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);

  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/assignments/:id", "/settings/:path*"],
};
