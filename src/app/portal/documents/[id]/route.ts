import { authSettings, identity } from "@/cms/access";
import { database } from "@/db/connect";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await identity();
  if (process.env.PORTAL_ENABLED !== "true" || !user)
    return new Response(null, { status: 404 });
  const { id } = await params;
  if (!/^[a-f\d-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const {
    rows: [r],
  } = await database().query(
    "SELECT document_bytes FROM customer_projects p JOIN memberships m ON m.tenant_id=p.tenant_id WHERE p.id=$1 AND m.issuer=$2 AND m.subject=$3",
    [id, authSettings()!.issuer, user.subject],
  );
  if (!r?.document_bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(r.document_bytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="handover-document"',
    },
  });
}
