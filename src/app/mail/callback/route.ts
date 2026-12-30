import { NextResponse, type NextRequest } from "next/server";
import { workspace } from "@/workspaces/permissions";
import { completeGraph } from "@/workspaces/graph-auth";
export async function GET(req: NextRequest) {
  const p = await workspace(),
    q = req.nextUrl.searchParams;
  if (p)
    try {
      await completeGraph(
        p,
        req.cookies.get("__Secure-vsgh-connect")!.value,
        q.get("code")!,
        q.get("state")!,
      );
      const res = NextResponse.redirect(process.env.AUTH_URL + "/mail");
      res.cookies.set("__Secure-vsgh-connect", "", {
        secure: true,
        path: "/mail/callback",
        maxAge: 0,
      });
      return res;
    } catch {}
  return new Response(
    "Could not verify this connection. Return to Mail settings and reconnect.",
    { status: 403 },
  );
}
