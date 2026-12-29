import { transaction, audit } from "@/db/connect";
import { configuration, companyEmail } from "@/lib/activation";
import type { Actor } from "./access";
import type { PoolClient } from "pg";
export const roles = [
  "administrator",
  "editor",
  "technical",
  "business",
  "publisher",
  "operator",
  "auditor",
];
export class Feedback extends Error {}
export function check(
  condition: unknown,
  msg = "Access denied",
): asserts condition {
  if (!condition) throw new Feedback(msg);
}
export async function admit(
  issuer: string,
  sub: string,
  email?: string,
  verified?: boolean,
) {
  return transaction(async (c) => {
    const address = email?.trim().toLowerCase();
    const person = (
      await c.query(
        "select id,active,work_email from staff where issuer=$1 and subject=$2 for update",
        [issuer, sub],
      )
    ).rows[0];
    if (
      person?.active &&
      person.work_email &&
      (!verified || address !== person.work_email.toLowerCase())
    )
      return false;
    if (address && verified && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      const invites = await c.query(
        "delete from invitations where issuer=$1 and lower(email)=$2 and expires>now() returning *",
        [issuer, address],
      );
      for (const i of invites.rows) {
        if (i.role) {
          check(!person && (configuration().local || companyEmail(address)));
          await c.query(
            "insert into staff(issuer,subject,display_name,role,work_email,verified_at) values($1,$2,$3,$4,$5,now())",
            [issuer, sub, i.display_name, i.role, address],
          );
        } else
          await c.query(
            "insert into memberships(issuer,subject,tenant_id,manager) values($1,$2,$3,$4) on conflict do nothing",
            [issuer, sub, i.tenant_id, i.manager],
          );
        await audit(c, "identity", "accepted-invitation", i.id);
      }
      if (
        person?.active &&
        !person.work_email &&
        (configuration().local || companyEmail(address))
      )
        await c.query(
          "update staff set work_email=$1,verified_at=now(),display_name=coalesce(display_name,$2) where id=$3",
          [address, address.split("@")[0], person.id],
        );
    }
    if (process.env.VSGH_WORKSPACES === "true" && verified && address) {
      const { verifyWorkspace } = await import("@/workspaces/enroll");
      const accepted = await verifyWorkspace(c, issuer, sub, address);
      if (accepted !== null) return accepted;
    }
    return Boolean(
      (
        await c.query(
          "select 1 from staff where issuer=$1 and subject=$2 and active union all select 1 from memberships where issuer=$1 and subject=$2 and $3",
          [issuer, sub, configuration().portal],
        )
      ).rowCount,
    );
  });
}
export async function directoryChange(c: PoolClient, a: Actor, f: FormData) {
  check(a.role === "administrator" && a.employee);
  const issuer = process.env.OIDC_ISSUER!,
    get = (k: string) => String(f.get(k) ?? "").trim(),
    action = get("action"),
    id = get("id");
  await c.query("select pg_advisory_xact_lock(191701)");
  if (action === "invite-staff" || action === "invite-member") {
    const email = get("email").toLowerCase(),
      staff = action === "invite-staff";
    check(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
        email.length <= 254 &&
        get("display").length >= 2 &&
        get("display").length <= 100 &&
        (!staff ||
          ((configuration().local || companyEmail(email)) &&
            roles.includes(get("role")))),
      "Supply a valid name and verified work address.",
    );
    if (staff && process.env.VSGH_WORKSPACES === "true")
      check(
        get("role") !== "administrator" || a.seat,
        "Only a superadmin can invite an administrator.",
      );
    if (staff)
      check(
        !(
          await c.query(
            "select 1 from staff where issuer=$1 and lower(work_email)=$2",
            [issuer, email],
          )
        ).rowCount,
        "Use the existing staff record.",
      );
    await c.query("delete from invitations where expires<=now()");
    const result = await c.query(
      "insert into invitations(issuer,email,display_name,role,tenant_id,manager,actor) values($1,$2,$3,$4,$5,$6,$7) returning id",
      [
        issuer,
        email,
        get("display"),
        staff ? get("role") : null,
        staff ? null : get("tenant"),
        !staff && get("manager") === "on",
        a.id,
      ],
    );
    await audit(c, a.id, action, result.rows[0].id);
    return;
  }
  if (action === "cancel-invite" || action === "remove-member") {
    const result = await c.query(
      action === "cancel-invite"
        ? "delete from invitations where id=$1 and issuer=$2"
        : "delete from memberships where id=$1 and issuer=$2 returning subject",
      [id, issuer],
    );
    check(result.rowCount);
    if (result.rows[0]) await revoke(c, result.rows[0].subject);
  } else {
    check(
      action === "staff" && id !== a.employee && roles.includes(get("role")),
      "Use a second administrator to change your own access.",
    );
    const current = (
      await c.query(
        "select * from staff where id=$1 and issuer=$2 for update",
        [id, issuer],
      )
    ).rows[0];
    check(current);
    if (
      process.env.VSGH_WORKSPACES === "true" &&
      (get("role") === "administrator" || current.role === "administrator")
    )
      check(a.seat, "Only a superadmin can change administrator privileges.");
    check(
      !(
        await c.query(
          "select 1 from principals p join owner_seats s on s.principal=p.id where p.issuer=$1 and p.subject=$2",
          [issuer, current.subject],
        )
      ).rowCount,
      "Use the seat recovery workflow.",
    );
    const active = get("active") === "on",
      role = get("role");
    if (
      current.active &&
      current.role === "administrator" &&
      (!active || role !== "administrator")
    )
      check(
        (
          await c.query(
            "select 1 from staff where issuer=$1 and active and role='administrator' and id<>$2",
            [issuer, id],
          )
        ).rowCount,
        "Keep an active administrator.",
      );
    await c.query(
      "update staff set role=$1,active=$2,updated_at=now() where id=$3",
      [role, active, id],
    );
    await revoke(c, current.subject);
    if (!active || !["operator", "administrator"].includes(role)) {
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action,previous_owner) select id,$2,'REASSIGN_REQUIRED',$1 from enquiries where employee=$1 and status<>'CLOSED'",
        [id, a.id],
      );
      await c.query(
        "update enquiries set employee=null,version=version+1 where employee=$1 and status<>'CLOSED'",
        [id],
      );
      await c.query(
        "update customer_projects set version=version+1 where owner_id=$1 and stage<>'COMPLETE'",
        [id],
      );
      await c.query(
        "update tickets set version=version+1 where owner_id=$1 and status<>'CLOSED'",
        [id],
      );
      await c.query(
        "update outbox set state='CANCELLED',failure='Recipient inactive' where employee=$1 and state='PENDING'",
        [id],
      );
    }
    await audit(
      c,
      a.id,
      [current.role, role, active ? "active" : "revoked"].join(" → "),
      id,
    );
  }
  await audit(c, a.id, action, id);
}
async function revoke(c: PoolClient, subject: string) {
  const { providerId } = await import("./access");
  await c.query(
    'delete from sessions where "userId" in (select "userId" from accounts where provider=$1 and "providerAccountId"=$2)',
    [providerId(process.env.OIDC_ISSUER!), subject],
  );
}
