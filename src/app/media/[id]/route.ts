import { publicRelease } from "@/lib/public-release";
import { launchPartner } from "@/cms/launch-partner";
import { database } from "@/db/connect";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (publicRelease()) {
    if (id !== "partner-logo") return new Response(null, { status: 404 });
    return new Response(new Uint8Array(launchPartner().logo), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (!/^[a-f0-9]{8}-[a-f0-9-]{27}$/.test(id) || !process.env.DATABASE_URL)
    return new Response(null, { status: 404 });
  const {
    rows: [r],
  } = await database().query(
    "SELECT coalesce((select bytes from media_sizes where media_id=media.id and width=$2),derivative) derivative,mime FROM media WHERE id=$1 AND status='APPROVED'",
    [
      id,
      Number(new URL(request.url).searchParams.get("w")) === 480
        ? 480
        : Number(new URL(request.url).searchParams.get("w")) === 960
          ? 960
          : 0,
    ],
  );
  return r
    ? new Response(new Uint8Array(r.derivative), {
        headers: {
          "Content-Type": r.mime,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
}
