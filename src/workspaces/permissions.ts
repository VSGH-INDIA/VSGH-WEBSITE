import "server-only";
import { identity, authSettings, staff } from "@/cms/access";
import { database } from "@/db/connect";
import { configuration } from "@/lib/activation";
import { enabled } from "./registry";
export type Box = {
  id: string;
  name: string;
  address: string;
  signature: string;
  state: string;
  send_as: boolean;
  manage: boolean;
  provider_id: string;
};
export const localMail = () =>
  configuration().local && process.env.LOCAL_CAPTURE === "true" && enabled();
export async function workspace() {
  const session = await identity();
  if (!session || !enabled()) return null;
  const db = database(),
    issuer = authSettings()!.issuer;
  const p = (
    await db.query(
      `select p.id,p.email,p.name,p.settings,p.mail_admin,p.sync_at,p.graph_id,s.seat,ms.workspace from principals p left join mail_state ms on ms.principal=p.id left join owner_seats s on s.principal=p.id and not s.suspended where p.issuer=$1 and p.subject=$2 and p.enabled`,
      [issuer, session.subject],
    )
  ).rows[0];
  if (!p) return null;
  const cms = await staff();
  const boxes = (
    await db.query<Box>(
      `select b.*,g.send_as,g.manage from mailboxes b join delegations g on g.box=b.id where g.principal=$1 and b.state='Active' and not exists(select 1 from access_requests a where a.issuer=$4 and a.verified_subject=$5 and a.seat is not null and a.state<>'Active' and $3::int is null) and g.verified_at is not null and ($2 or g.verified_at>now()-interval '24 hours') and ($3::int is null or (g.manage and g.send_as)) order by case b.id when 'sales' then 0 else 1 end,b.name`,
      [p.id, localMail(), p.seat, issuer, session.subject],
    )
  ).rows;
  return {
    last: p.workspace as string | undefined,
    id: p.id as string,
    name: p.name as string,
    email: p.email as string,
    settings: p.settings as Record<string, string>,
    seat: p.seat as number | null,
    admin: Boolean(p.seat || p.mail_admin),
    graph: p.graph_id as string | null,
    synced: p.sync_at as Date | null,
    boxes,
    cms,
    session,
  };
}
export type Person = NonNullable<Awaited<ReturnType<typeof workspace>>>;
export function permittedBox(
  p: Person,
  id: string,
  op: "read" | "manage" | "send_as" = "read",
) {
  const box = p.boxes.find((x) => x.id === id);
  if (!box || (op !== "read" && !box[op]))
    throw Error("Mailbox permission required");
  return box;
}
