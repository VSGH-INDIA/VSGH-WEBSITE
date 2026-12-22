import { staff } from "@/cms/access";
import { audit, transaction } from "@/db/connect";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const a = await staff(),
    { id } = await params;
  if (
    !a ||
    !["administrator", "operator"].includes(a.role) ||
    !/^[a-f0-9-]{36}$/.test(id)
  )
    return new Response(null, { status: 404 });
  return transaction(async (c) => {
    const r = (
      await c.query(
        "select h.bytes from handovers h join customer_projects p on p.id=h.project_id where h.id=$1 and ($2 or p.owner_id=$3)",
        [id, a.role === "administrator", a.employee],
      )
    ).rows[0];
    if (!r) return new Response(null, { status: 404 });
    await audit(c, a.id, "staff-download", id);
    return new Response(new Uint8Array(r.bytes), {
      headers: {
        "Content-Disposition": "attachment; filename=handover",
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
