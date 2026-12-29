import { NextResponse } from "next/server";
import { workspace } from "@/workspaces/permissions";
import { connectGraph } from "@/workspaces/graph-auth";
export async function GET() {
  const p = await workspace();
  if (p)
    try {
      const r = await connectGraph(p),
        res = NextResponse.redirect(r.url);
      res.cookies.set("__Secure-vsgh-connect", r.cookie, {
        secure: true,
        sameSite: "lax",
        httpOnly: true,
        path: "/mail/callback",
        maxAge: 300,
      });
      return res;
    } catch {}
  return new Response(
    "Sign in again and ask your administrator to confirm your Microsoft account mapping.",
    { status: 403 },
  );
}
