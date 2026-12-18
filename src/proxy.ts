import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only: checks that a session cookie exists. Every
 * protected page, server action and route handler still validates the
 * session against the database.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request, { cookiePrefix: "teachflow" })) {
    return NextResponse.next();
  }

  const signInUrl = new URL("/entrar", request.url);
  signInUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(signInUrl);
}

export const config = {
  matcher: [
    "/painel/:path*",
    "/conta/:path*",
    "/onboarding/:path*",
    "/alunos/:path*",
    "/turmas/:path*",
    "/aulas/:path*",
    "/cadastros/:path*",
    "/financeiro/:path*",
  ],
};
