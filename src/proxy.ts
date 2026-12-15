import { NextResponse, type NextRequest } from "next/server";

/**
 * China geo-block (owner decision 2026-12-13: no clients from China; repeated
 * bot sessions from CN IPs). Vercel sets x-vercel-ip-country from the client
 * IP; it cannot be spoofed by the visitor. On Netlify the header is absent,
 * so the block simply does not trigger there.
 *
 * Signed-out visitors to /account or /admin are sent to /login. This is an
 * edge-safe cookie-presence check only: importing @/lib/auth/server here
 * pulls pg / Node `os` into Netlify's Deno edge bundle, which fails the
 * deploy (NotCapable: sys access to "hostname"). The real session and the
 * admin role are re-checked on the server in app/account/layout.tsx,
 * app/admin/layout.tsx and every admin action, so a forged cookie gains
 * nothing.
 */
export default function proxy(request: NextRequest) {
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
  const hasSessionCookie = request.cookies
    .getAll()
    .some((cookie) => /session|auth/i.test(cookie.name));
  if (!hasSessionCookie) {
    return NextResponse.redirect(
      new URL(`/login?next=${encodeURIComponent(pathname + search)}`, request.url),
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/:path*",
};
