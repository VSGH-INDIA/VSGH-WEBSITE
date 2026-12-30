import { configuration } from "@/lib/activation";
import { publicRelease } from "@/lib/public-release";
import { NextResponse, type NextRequest } from "next/server";
import { securityHeaders } from "./lib/security-headers";
export function proxy(request: NextRequest) {
  // A Git preview can be built before its isolated storage is provisioned.
  // Never render partial content or infer permission to serve the live snapshot.
  if (
    process.env.VERCEL_ENV === "preview" &&
    !publicRelease() &&
    !process.env.DATABASE_URL
  ) {
    const closed =
      /^\/(admin|mail|employee|portal|demo|\.well-known|api\/auth)(?:\/|$)/i.test(
        request.nextUrl.pathname,
      );
    return new NextResponse(
      closed ? null : "This preview is waiting for staging configuration.",
      {
        status: closed ? 404 : 503,
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Security-Policy":
            "default-src 'none'; frame-ancestors 'none'",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
        },
      },
    );
  }
  if (
    (/^\/(admin|mail)\/signup\/?$/i.test(request.nextUrl.pathname) &&
      (process.env.VSGH_WORKSPACES !== "true" || !configuration().identity)) ||
    (publicRelease() &&
      /^\/(admin|mail|employee|portal|api\/auth)(?:\/|$)/i.test(
        request.nextUrl.pathname,
      ))
  ) {
    return new NextResponse(null, {
      status: 404,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    });
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  let csp = securityHeaders(
    process.env.VERCEL_ENV === "production" ||
      process.env.VSGH_ENV === "production",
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
  const previewFrame =
    request.nextUrl.pathname === "/admin/preview" &&
    request.nextUrl.searchParams.get("frame") === "1";
  if (previewFrame)
    csp = csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
  if (request.nextUrl.pathname === "/admin/preview")
    csp = csp.replace("frame-src https:", "frame-src 'self' https:");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  headers.set("x-nonce", nonce);
  headers.set(
    "x-vsgh-private",
    /^\/(admin|mail|employee|portal)(?:\/|$)/.test(request.nextUrl.pathname)
      ? "1"
      : "0",
  );
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  if (previewFrame) res.headers.set("X-Frame-Options", "SAMEORIGIN");
  if (
    process.env.VERCEL_ENV === "preview" ||
    process.env.VSGH_ENV === "staging"
  )
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (
    /^\/(admin|mail|employee|portal|api)(?:\/|$)/.test(request.nextUrl.pathname)
  ) {
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return res;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
