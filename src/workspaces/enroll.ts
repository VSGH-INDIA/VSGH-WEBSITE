import type { PoolClient } from "pg";
import { audit } from "@/db/connect";
import { configuration } from "@/lib/activation";
export async function verifyWorkspace(
  c: PoolClient,
  issuer: string,
  subject: string,
  email: string,
) {
  const q = (
    await c.query(
      "select * from access_requests where issuer=$1 and email=$2 and state in ('Verify','Invited','Pending','Failed','Provisioning') and expires>now() for update",
      [issuer, email],
    )
  ).rows;
  const staff = (
    await c.query(
      "select * from staff where issuer=$1 and subject=$2 and active",
      [issuer, subject],
    )
  ).rows[0];
  const old = (
    await c.query(
      "select * from principals where issuer=$1 and (subject=$2 or email=$3) for update",
      [issuer, subject, email],
    )
  ).rows;
  if (old.some((x) => !x.enabled || x.subject !== subject || x.email !== email))
    return false;
  if (!old.length && !q.length && !staff) return null;
  const p = (
    await c.query(
      "insert into principals(issuer,subject,name,email,last_login) values($1,$2,$3,$4,now()) on conflict(issuer,subject) do update set last_login=now() returning *",
      [issuer, subject, staff?.display_name || q[0]?.name || email, email],
    )
  ).rows[0];
  for (const r of q) {
    if (r.verified_subject && r.verified_subject !== subject) return false;
    if (r.state === "Verify") {
      await c.query(
        "update access_requests set verified_subject=$2,state='Pending' where id=$1",
        [r.id, subject],
      );
      await audit(c, p.id, "verified", r.id);
    }
    if (r.state !== "Invited") continue;
    if (
      r.workspace === "mail" &&
      (await c.query("select 1 from owner_seats where principal=$1", [p.id]))
        .rowCount
    )
      continue;
    if (r.workspace === "cms") {
      if (
        !r.seat &&
        (await c.query("select 1 from owner_seats where principal=$1", [p.id]))
          .rowCount
      )
        continue;
      if (r.seat)
        await c.query("insert into owner_seats(seat,principal) values($1,$2)", [
          r.seat,
          p.id,
        ]);
      await c.query(
        "insert into staff(issuer,subject,display_name,role,verified_at,work_email) values($1,$2,$3,$4,now(),$5) on conflict(issuer,subject) do update set active=true,role=excluded.role,verified_at=now(),work_email=excluded.work_email",
        [issuer, subject, r.name, r.seat ? "administrator" : r.approved, email],
      );
    }
    if (r.workspace === "mail") {
      if (r.approved === "mail_admin")
        await c.query("update principals set mail_admin=true where id=$1", [
          p.id,
        ]);
      else {
        const [box, level] = r.approved.split(":");
        const activated = await c.query(
          "insert into delegations(principal,box,manage,send_as,verified_at,evidence) select $1,m.id,$2,$3,case when $6 then now() else o.updated_at end,$4 from mailboxes m left join operations o on o.key='exchange:'||m.id where m.id=$5 and m.state='Active' and ($6 or (o.status=$4 and o.updated_at>now()-interval '24 hours')) on conflict(principal,box) do update set manage=excluded.manage,send_as=excluded.send_as,verified_at=excluded.verified_at,evidence=excluded.evidence",
          [
            p.id,
            !!r.seat || level !== "read",
            !!r.seat || level === "send",
            configuration().local ? "Loopback" : r.evidence,
            box,
            configuration().local,
          ],
        );
        if (!activated.rowCount) continue;
      }
    }
    await c.query(
      "update access_requests set state='Active',verified_subject=$2 where id=$1",
      [r.id, subject],
    );
    await audit(c, p.id, "activated " + r.workspace, r.id);
  }
  return true;
}
