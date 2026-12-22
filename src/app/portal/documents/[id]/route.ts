import { configuration } from "@/lib/activation";
import { authSettings, identity } from "@/cms/access";
import { transaction, audit } from "@/db/connect";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await identity();
  if (!configuration().portal || !user)
    return new Response(null, { status: 404 });
  const { id } = await params;
  if (!/^[a-f\d-]{36}$/.test(id)) return new Response(null, { status: 404 });
  return transaction(async (c) => {
    const {
      rows: [r],
    } = await c.query(
      "SELECT document_bytes FROM customer_projects p JOIN memberships m ON m.tenant_id=p.tenant_id WHERE p.id=$1 AND m.issuer=$2 AND m.subject=$3",
      [id, authSettings()!.issuer, user.subject],
    );
    if (!r?.document_bytes) return new Response(null, { status: 404 });
    await audit(c, user.id, "customer-download", id);
    return new Response(new Uint8Array(r.document_bytes), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="handover-document"',
      },
    });
  });
}
