import { NextResponse, type NextRequest } from "next/server";
import { auth, isAuthConfigured } from "@/lib/auth/server";

/**
 * China geo-block (owner decision 2026-12-13: no clients from China; repeated
 * bot sessions from CN IPs). Vercel sets x-vercel-ip-country from the client
 * IP; it cannot be spoofed by the visitor.
 *
 * Signed-out visitors to /account or /admin are sent to /login by Neon Auth's middleware.
 * The admin role is re-checked on the server in app/admin/layout.tsx and every admin action.
 */
export default async function proxy(request: NextRequest) {
  if (request.headers.get("x-vercel-ip-country") === "CN") {
    return new NextResponse("This site is not available in your region.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  const { pathname, search } = request.nextUrl;
  if (!pathname.startsWith("/account") && !pathname.startsWith("/admin")) {
    return NextResponse.next();
  }
  if (!isAuthConfigured()) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, request.url));
  }
  return auth().middleware({ loginUrl: "/login" })(request);
}

export const config = {
  matcher: "/:path*",
};
