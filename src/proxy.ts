import { NextResponse, type NextRequest } from "next/server";
import { securityHeaders } from "./lib/security-headers";
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  let csp = securityHeaders(
    process.env.VERCEL_ENV === "production",
    process.env.NODE_ENV === "development",
  )
    .find((h) => h.key === "Content-Security-Policy")!
    .value.replace(
      "script-src 'self' 'unsafe-inline'",
      "script-src 'self' 'nonce-" + nonce + "'",
    );
  if (
    request.nextUrl.pathname.startsWith("/api/auth/") &&
    process.env.OIDC_ISSUER?.startsWith("https://")
  ) {
    csp = csp.replace(
      "form-action 'self'",
      "form-action 'self' " + new URL(process.env.OIDC_ISSUER).origin,
    );
  }
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  headers.set("x-nonce", nonce);
  headers.set(
    "x-vsgh-private",
    /^\/(admin|portal)(?:\/|$)/.test(request.nextUrl.pathname) ? "1" : "0",
  );
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  if (process.env.VERCEL_ENV === "preview")
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (/^\/(admin|portal|api)(?:\/|$)/.test(request.nextUrl.pathname)) {
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return res;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
