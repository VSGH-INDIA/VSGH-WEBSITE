import { isSameSiteContactRequest } from "@/lib/contact-validation";
import { staff, identity } from "@/cms/access";
import { audit, transaction } from "@/db/connect";
export async function POST(req: Request) {
  const actor = await staff();
  if (
    !actor ||
    !(await identity())?.fresh ||
    !["operator", "administrator"].includes(actor.role) ||
    !isSameSiteContactRequest(req)
  )
    return new Response(null, { status: 403 });
  const data = await transaction(async (c) => {
    await audit(c, actor.id, "export-enquiries", "private-export");
    return (
      await c.query(
        "SELECT id,category,status,details,created_at FROM enquiries WHERE category<>'careers' AND ($1::boolean OR employee=$2) ORDER BY created_at",
        [actor.role === "administrator", actor.employee],
      )
    ).rows;
  });
  return Response.json(data, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="enquiries.json"',
    },
  });
}
