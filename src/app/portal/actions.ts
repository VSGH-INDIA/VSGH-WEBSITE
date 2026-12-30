"use server";
import { configuration } from "@/lib/activation";
import { identity, authSettings, mutationOriginAllowed } from "@/cms/access";
import { portalChange } from "@/cms/portal";
import { transaction, audit } from "@/db/connect";
import { revalidatePath } from "next/cache";
export async function portalAction(_: string, form: FormData) {
  const user = await identity();
  if (!user || !(await mutationOriginAllowed()) || !configuration().portal)
    return "Access denied.";
  const tenant = String(form.get("tenant")),
    input = Object.fromEntries(
      [...form].filter(([k]) => k !== "tenant" && !k.startsWith("$ACTION")),
    );
  try {
    if (input.action === "invite" && !user.fresh)
      return "Sign in again before authorizing a new member.";
    if (input.action === "handover") {
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        !file.size ||
        file.size > 250000 ||
        !file.name.endsWith(".txt")
      )
        throw Error();
      const bytes = Buffer.from(await file.arrayBuffer());
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (bytes.includes(0)) throw Error();
      await transaction(async (c) => {
        const r = await c.query(
          "UPDATE customer_projects p SET document_bytes=$1,document_name=$2 FROM memberships m WHERE p.tenant_id=$3 AND p.id=$4 AND p.lead IS NULL AND p.owner_id IS NULL AND m.tenant_id=p.tenant_id AND m.issuer=$5 AND m.subject=$6 AND m.manager",
          [
            bytes,
            file.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 100),
            tenant,
            input.project,
            authSettings()!.issuer,
            user.subject,
          ],
        );
        if (!r.rowCount) throw Error();
        await c.query(
          "update handovers set state='WITHDRAWN' where project_id=$1 and state='RELEASED'",
          [input.project],
        );
        await c.query(
          "insert into handovers(project_id,version,filename,bytes,actor,state) select p.id,coalesce((select max(version) from handovers where project_id=p.id),0)+1,p.document_name,p.document_bytes,$2,'RELEASED' from customer_projects p where id=$1",
          [input.project, user.id],
        );
        await audit(c, user.id, "project-handover", String(input.project));
      });
    } else
      await portalChange(
        { ...user, issuer: authSettings()!.issuer },
        tenant,
        input,
      );
    revalidatePath("/portal");
    return "Saved.";
  } catch {
    return "Unable to save. Check your access, fields and record status.";
  }
}
