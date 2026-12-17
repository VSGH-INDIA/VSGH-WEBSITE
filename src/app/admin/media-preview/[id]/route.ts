import { staff } from "@/cms/access";
import { database } from "@/db/connect";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await staff();
  if (!actor || ["operator", "auditor"].includes(actor.role))
    return new Response(null, { status: 403 });
  const { id } = await params;
  if (!/^[a-f\d-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const {
    rows: [r],
  } = await database().query(
    "SELECT derivative FROM media WHERE id=$1 AND status<>'ARCHIVED'",
    [id],
  );
  return r
    ? new Response(new Uint8Array(r.derivative), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
