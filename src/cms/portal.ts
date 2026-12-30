import { z } from "zod";
import { audit, database, transaction } from "@/db/connect";
export type Principal = { issuer: string; subject: string; id: string };
export const portalInput = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("ticket"),
    title: z.string().trim().min(3).max(160),
    category: z.enum(["Support", "Maintenance", "Project"]),
    body: z.string().trim().min(4).max(2400),
  }),
  z.strictObject({
    action: z.literal("message"),
    ticket: z.uuid(),
    body: z.string().trim().min(1).max(2400),
  }),
  z.strictObject({
    action: z.literal("status"),
    ticket: z.uuid(),
    status: z.enum(["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"]),
    assigned: z.string().max(120),
  }),
  z.strictObject({
    action: z.literal("project"),
    title: z.string().trim().min(2).max(160),
    summary: z.string().trim().min(3).max(3000),
  }),
  z
    .strictObject({
      action: z.literal("agreement"),
      tier: z.string().trim().min(2).max(150),
      starts: z.iso.date(),
      ends: z.iso.date(),
      renewal: z.iso.date(),
    })
    .refine(
      (v) => v.starts <= v.renewal && v.renewal <= v.ends,
      "Renewal must fall during the agreement.",
    ),
  z.strictObject({
    action: z.literal("visit"),
    agreement: z.uuid(),
    note: z.string().min(2).max(1200),
  }),
  z.strictObject({
    action: z.literal("invite"),
    email: z.email().max(254),
    display: z.string().trim().min(2).max(100),
  }),
]);
export async function portfolio(person: Principal, tenant: string) {
  return transaction(async (c) => {
    const m = await c.query(
      "SELECT manager FROM memberships WHERE issuer=$1 AND subject=$2 AND tenant_id=$3 FOR SHARE",
      [person.issuer, person.subject, tenant],
    );
    if (!m.rowCount) throw Error("Access denied");
    const args = [tenant];
    return {
      manager: m.rows[0].manager as boolean,
      tickets: (
        await c.query(
          "SELECT id,title,status,category,priority,resolution,owner_id is null customer_managed,coalesce((select display_name from staff where id=tickets.owner_id),assigned) assigned FROM tickets WHERE tenant_id=$1 ORDER BY created_at DESC",
          args,
        )
      ).rows,
      messages: (
        await c.query(
          "SELECT ticket_id,body,created_at FROM ticket_messages WHERE tenant_id=$1 AND NOT internal ORDER BY created_at",
          args,
        )
      ).rows,
      projects: (
        await c.query(
          "SELECT id,title,summary,document_name,owner_id is null and lead is null customer_managed,stage,milestones,next_step,completion,starts::text,ends::text FROM customer_projects WHERE tenant_id=$1",
          args,
        )
      ).rows,
      agreements: (
        await c.query(
          "SELECT id,tier,starts::text,ends::text,renewal::text,visits,renewal BETWEEN current_date AND current_date+30 AS due FROM agreements WHERE tenant_id=$1",
          args,
        )
      ).rows,
    };
  });
}
export async function portalChange(
  person: Principal,
  tenant: string,
  input: unknown,
) {
  const d = portalInput.parse(input);
  await transaction(async (c) => {
    const {
      rows: [m],
    } = await c.query(
      "SELECT manager FROM memberships WHERE issuer=$1 AND subject=$2 AND tenant_id=$3 FOR SHARE",
      [person.issuer, person.subject, tenant],
    );
    if (!m || (!m.manager && !["ticket", "message"].includes(d.action)))
      throw Error("Access denied");
    if (d.action === "ticket") {
      const {
        rows: [t],
      } = await c.query(
        "INSERT INTO tickets(tenant_id,title,category) VALUES($1,$2,$3) RETURNING id",
        [tenant, d.title, d.category],
      );
      await c.query(
        "INSERT INTO ticket_messages(ticket_id,tenant_id,actor,body) VALUES($1,$2,$3,$4)",
        [t.id, tenant, person.id, d.body],
      );
      await c.query(
        "insert into outbox(ticket_id,event_kind,event_key) values($1,'TICKET',$2)",
        [t.id, "open:" + t.id],
      );
    } else if (d.action === "message") {
      const result = await c.query(
        "INSERT INTO ticket_messages(ticket_id,tenant_id,actor,body) SELECT id,tenant_id,$3,$4 FROM tickets WHERE id=$1 AND tenant_id=$2 AND status<>'CLOSED'",
        [d.ticket, tenant, person.id, d.body],
      );
      if (!result.rowCount) throw Error("Ticket unavailable");
      await c.query(
        "insert into outbox(ticket_id,event_kind,employee,event_key) select id,'TICKET',owner_id,'reply:'||gen_random_uuid()::text from tickets where id=$1 and tenant_id=$2 and owner_id is not null",
        [d.ticket, tenant],
      );
    } else if (d.action === "status") {
      const result = await c.query(
        "UPDATE tickets SET status=$1,assigned=$2 WHERE tenant_id=$3 AND id=$4 AND owner_id is null",
        [d.status, d.assigned, tenant, d.ticket],
      );
      if (!result.rowCount) throw Error("Ticket unavailable");
      await c.query(
        "INSERT INTO ticket_messages(ticket_id,tenant_id,actor,body) VALUES($1,$2,$3,$4)",
        [d.ticket, tenant, person.id, "Status changed to " + d.status],
      );
    } else if (d.action === "project") {
      await c.query(
        "INSERT INTO customer_projects(tenant_id,title,summary) VALUES($1,$2,$3)",
        [tenant, d.title, d.summary],
      );
    } else if (d.action === "agreement") {
      await c.query(
        "INSERT INTO agreements(tenant_id,tier,starts,ends,renewal) VALUES($1,$2,$3,$4,$5)",
        [tenant, d.tier, d.starts, d.ends, d.renewal],
      );
    } else if (d.action === "visit") {
      const r = await c.query(
        "UPDATE agreements SET visits=array_append(visits,$3) WHERE tenant_id=$1 AND id=$2",
        [
          tenant,
          d.agreement,
          new Date().toISOString().slice(0, 10) + " · " + d.note,
        ],
      );
      if (!r.rowCount) throw Error("Agreement unavailable");
    } else if (d.action === "invite") {
      await c.query(
        "INSERT INTO invitations(issuer,email,tenant_id,display_name,actor) VALUES($1,lower($2),$3,$4,$5)",
        [person.issuer, d.email, tenant, d.display, person.id],
      );
    }
    await audit(c, person.id, "portal-" + d.action, tenant);
  });
}
export async function memberships(person: Principal) {
  return (
    await database().query(
      "SELECT t.id,t.name FROM memberships m JOIN tenants t ON t.id=m.tenant_id WHERE m.issuer=$1 AND m.subject=$2 ORDER BY t.name",
      [person.issuer, person.subject],
    )
  ).rows;
}
