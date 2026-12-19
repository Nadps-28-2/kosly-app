import { getSessionCookie } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export default async function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  const { pathname } = request.nextUrl;

  const protectedRoutes = [
    "/",
    "/dashboard",
    "/admin",
    "/kamar",
    "/langganan",
    "/pengaturan",
    "/perawatan",
    "/rekap",
    "/tagihan",
  ];

  const isProtectedRoute = protectedRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  );

  const isAuthPage = pathname === "/masuk" || pathname === "/daftar";
  const isEmailOtpVerificationPage =
    pathname === "/daftar" && request.nextUrl.searchParams.get("step") === "otp";

  let hasValidSession = false;
  if (sessionCookie) {
    try {
      const sessionData = await auth.api.getSession({
        headers: request.headers,
      });
      if (sessionData?.user && sessionData?.session) {
        const expiresAt = sessionData.session.expiresAt
          ? new Date(sessionData.session.expiresAt).getTime()
          : 0;
        hasValidSession = !expiresAt || expiresAt > Date.now();
      }
    } catch {
      hasValidSession = false;
    }
  }

  if (!hasValidSession) {
    if (isProtectedRoute && !isAuthPage) {
      const redirectUrl = new URL(
        sessionCookie ? "/masuk?expired=1" : "/masuk",
        request.url
      );
      return NextResponse.redirect(redirectUrl);
    }
  } else {
    if (isAuthPage && !isEmailOtpVerificationPage) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|brand).*)"],
};
