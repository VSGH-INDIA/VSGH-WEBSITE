"use server";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { audit, transaction, database } from "@/db/connect";
import {
  authSettings,
  mutationOriginAllowed,
  providerId,
  identity,
} from "@/cms/access";
import { check, Feedback, roles } from "@/cms/directory";
import { databaseLimit } from "@/cms/enquiries";
import { localMail, workspace } from "./permissions";
import { available, enabled, address } from "./registry";
import { createHash } from "node:crypto";
const fields = (f: FormData) => (k: string) =>
  String(f.get(k) || "")
    .trim()
    .slice(0, 240);
export async function requestAccess(f: FormData) {
  const get = fields(f),
    email = get("email").toLowerCase(),
    area = get("area"),
    name = get("name"),
    department = get("department"),
    reason = (get("type") ? get("type") + " · " : "") + get("reason"),
    proposed = get("proposed").toLowerCase();
  check(
    enabled() &&
      (await mutationOriginAllowed()) &&
      ["cms", "mail"].includes(area),
  );
  const url = area === "cms" ? "/admin/signup" : "/mail/signup";
  if (
    !z.email().safeParse(email).success ||
    name.length < 2 ||
    !department ||
    !get("reason") ||
    (proposed && (!available(proposed) || area !== "mail"))
  )
    redirect(url + "?invalid=1");
  if (
    await databaseLimit(
      "signup-" + createHash("sha256").update(email).digest("hex"),
    )
  ) {
    await transaction(async (c) => {
      const issuer = authSettings()!.issuer;
      await c.query(
        "update access_requests set state='Expired' where expires<=now() and state in ('Verify','Invited','Pending','Provisioning','Failed')",
      );
      const reserved =
        proposed &&
        (await c.query("select 1 from mailboxes where id=$1", [proposed]))
          .rowCount;
      if (!reserved)
        await c.query(
          "insert into access_requests(workspace,issuer,email,name,department,responsibility,proposed,state) values($1,$2,$3,$4,$5,$6,$7,'Verify') on conflict do nothing",
          [area, issuer, email, name, department, reason, proposed || null],
        );
    });
  }
  redirect(url + "?verify=1");
}
export async function closeSessions() {
  const s = await identity();
  check(s && (await mutationOriginAllowed()));
  await database().query('delete from sessions where "userId"=$1', [s.id]);
  redirect("/employee");
}
export async function accessAction(f: FormData) {
  const p = await workspace(),
    get = fields(f),
    a = get("action"),
    area = get("area"),
    cms = area === "cms",
    id = get("id"),
    issuer = authSettings()!.issuer;
  check(
    p &&
      (await mutationOriginAllowed()) &&
      (cms ? p.cms?.role === "administrator" : p.admin),
  );
  const url = cms ? "/admin/access-requests" : "/mail/admin";
  if (!p.session.fresh)
    redirect(url + "?error=Sign+out+and+sign+in+again+for+this+change");
  try {
    await transaction(async (c) => {
      await c.query("select pg_advisory_xact_lock(191701)");
      const current = (
        await c.query(
          "select p.*,s.seat from principals p left join owner_seats s on p.id=s.principal and not s.suspended where p.id=$1 and p.enabled for update of p",
          [p.id],
        )
      ).rows[0];
      check(
        current &&
          (!p.seat || current.seat === p.seat) &&
          (cms
            ? (
                await c.query(
                  "select 1 from staff where issuer=$1 and subject=$2 and active and role='administrator'",
                  [issuer, current.subject],
                )
              ).rowCount
            : current.seat || current.mail_admin),
      );
      const box = get("box"),
        level = get("level"),
        email = get("email").toLowerCase();
      const revoke = async (subject: string) =>
        c.query(
          'delete from sessions where "userId" in (select "userId" from accounts where provider=$1 and "providerAccountId"=$2)',
          [providerId(issuer), subject],
        );
      const invite = async (key: string) =>
        c.query(
          "insert into outbox(event_kind,access_request,event_key) values('INVITE',$1,$2)",
          [key, "invite:" + randomUUID()],
        );
      if (["Suspend", "Propose", "Confirm replacement"].includes(a)) {
        check(p.seat && get("confirm") === "on");
        const s = (
          await c.query(
            "select s.*,p.subject from owner_seats s join principals p on p.id=s.principal where seat=$1 for update",
            [Number(id)],
          )
        ).rows[0];
        check(s && s.principal !== p.id);
        if (a === "Suspend")
          check(
            !s.suspended &&
              (
                await c.query(
                  "select 1 from owner_seats where not suspended and seat<>$1",
                  [s.seat],
                )
              ).rowCount,
            "Keep one recovery owner active.",
          );
        if (a === "Suspend") {
          await c.query("update owner_seats set suspended=true where seat=$1", [
            s.seat,
          ]);
          await c.query(
            "update principals set enabled=false,graph_cache=null where id=$1",
            [s.principal],
          );
          await c.query(
            "update staff set active=false where issuer=$1 and subject=$2",
            [issuer, s.subject],
          );
          await c.query("delete from delegations where principal=$1", [
            s.principal,
          ]);
          await revoke(s.subject);
          await c.query(
            "insert into outbox(event_kind,event_key,service_target) select 'SECURITY',gen_random_uuid()::text,p.email from owner_seats s join principals p on p.id=s.principal where not suspended",
          );
        } else if (a === "Propose") {
          check(s.suspended && !s.replacement);
          const replacement = (
            await c.query(
              "select id from principals where issuer=$1 and email=$2 and enabled and last_login is not null and id not in (select principal from owner_seats)",
              [issuer, email],
            )
          ).rows[0];
          check(
            replacement,
            "Use a verified, signed-in candidate outside the three seats.",
          );
          await c.query(
            "update owner_seats set replacement=$1,proposed_by=$2 where seat=$3",
            [replacement.id, p.id, s.seat],
          );
        } else {
          check(
            s.suspended && s.replacement && s.proposed_by !== p.id,
            "Another owner must confirm the staged change.",
          );
          check(
            localMail() ||
              (
                await c.query(
                  "select 1 from operations where key=$1 and status='Verified' and updated_at>now()-interval '10 minutes'",
                  ["replace:" + s.principal + ":" + s.replacement],
                )
              ).rowCount,
            "Confirm provider revocation and replacement grants first.",
          );
          const r = (
            await c.query(
              "select * from principals where id=$1 and enabled for update",
              [s.replacement],
            )
          ).rows[0];
          check(r);
          await c.query(
            "update owner_seats set principal=$1,suspended=false,replacement=null,proposed_by=null where seat=$2",
            [r.id, s.seat],
          );
          await c.query(
            "insert into staff(issuer,subject,work_email,verified_at,display_name,role) values($1,$2,$3,now(),$4,'administrator') on conflict(issuer,subject) do update set active=true,role='administrator'",
            [issuer, r.subject, r.email, r.name],
          );
          await c.query(
            "insert into delegations select $1,m.id,true,true,case when $2 then now() else o.updated_at end,case when $2 then 'Local' else o.status end from mailboxes m left join operations o on o.key='exchange:'||m.id where $2 or o.updated_at>now()-interval '24 hours' on conflict(principal,box) do update set manage=true,send_as=true,verified_at=excluded.verified_at,evidence=excluded.evidence",
            [r.id, localMail()],
          );
          check(
            (
              await c.query(
                "select count(*)::int n from mailboxes m left join delegations g on g.principal=$1 and g.box=m.id where m.state<>'Active' or not coalesce(g.manage and g.send_as and g.verified_at>now()-interval '24 hours',false)",
                [r.id],
              )
            ).rows[0].n === 0,
            "Reconcile all mailboxes before confirming.",
          );
          await revoke(r.subject);
          await audit(c, p.id, "replaced " + s.principal, r.id);
        }
      } else if (a === "Record outcome") {
        check(
          !cms &&
            p.seat &&
            get("confirm") === "on" &&
            get("reference").length >= 6 &&
            ["Submitted", "Not submitted"].includes(get("outcome")),
        );
        const result = await c.query(
          "update mail_actions set outcome=$2 where id=$1 and outcome='Checking' and created_at<now()-interval '2 minutes' returning box",
          [id, get("outcome")],
        );
        check(
          result.rowCount,
          "Wait two minutes and confirm the provider trace.",
        );
        await audit(
          c,
          p.id,
          "reconciled " + get("outcome") + " " + result.rows[0].box,
          get("reference"),
        );
      } else if (a === "Register mailbox") {
        check(
          !cms && p.seat && available(box) && get("name") && get("signature"),
        );
        await c.query(
          "insert into mailboxes(id,name,address,signature,state) values($1,$2,$3,$4,$5)",
          [
            box,
            get("name"),
            address(box),
            get("signature"),
            localMail() ? "Active" : "Requested",
          ],
        );
        if (localMail())
          await c.query(
            "insert into delegations select principal,$1,true,true,now(),'Loopback' from owner_seats where not suspended",
            [box],
          );
      } else if (
        a === "Update signature" ||
        a === "Update footer" ||
        a === "Test sender"
      ) {
        check(!cms && p.seat);
        if (a === "Update signature")
          await c.query("update mailboxes set signature=$2 where id=$1", [
            id,
            get("signature"),
          ]);
        else if (a === "Update footer")
          await c.query("update service_senders set footer=$2 where id=$1", [
            id,
            get("footer"),
          ]);
        else {
          check(
            ["notifications", "enquiries"].includes(id) &&
              (localMail() || !!process.env.MAIL_TEST_RECIPIENT),
            "Set an approved test recipient first.",
          );
          await c.query(
            "insert into outbox(event_kind,event_key,service_target) values('TEST',$1,$2)",
            [randomUUID(), id],
          );
        }
      } else if (a === "Revoke") {
        check(!cms && p.seat && id !== p.id && get("confirm") === "on");
        const target = (
          await c.query(
            "select subject from principals where id=$1 and id not in (select principal from owner_seats)",
            [id],
          )
        ).rows[0];
        check(target);
        const before = (
          await c.query(
            "delete from delegations where principal=$1 and box=$2 returning manage,send_as",
            [id, box],
          )
        ).rows[0];
        check(before);
        await c.query("update principals set graph_cache=null where id=$1", [
          id,
        ]);
        await c.query(
          "update access_requests set state='Revoked' where issuer=$1 and verified_subject=$2 and workspace='mail' and split_part(approved,':',1)=$3",
          [issuer, target.subject, box],
        );
        await revoke(target.subject);
        await audit(
          c,
          p.id,
          "removed " + JSON.stringify(before),
          box + ":" + id,
        );
        if (!localMail())
          await c.query(
            "insert into operations(key,status) values($1,'Provider revocation pending') on conflict(key) do update set status=excluded.status",
            ["revoke:" + id + ":" + box],
          );
      } else {
        const role = cms
          ? get("role")
          : box === "mail_admin"
            ? box
            : box + ":" + level;
        if (["Invite", "Approve"].includes(a)) {
          check(
            cms
              ? roles.includes(role) && (role !== "administrator" || p.seat)
              : !!p.seat &&
                  (box === "mail_admin" ||
                    (["read", "manage", "send"].includes(level) &&
                      (
                        await c.query("select id from mailboxes where id=$1", [
                          box,
                        ])
                      ).rowCount)),
            "Only an owner can grant mailbox or administrator privileges.",
          );
        }
        if (a === "Invite")
          await c.query(
            "update access_requests set state='Expired' where issuer=$1 and email=$2 and expires<=now() and state in ('Verify','Pending','Failed','Provisioning','Invited')",
            [issuer, email],
          );
        let key = id;
        if (a === "Invite") {
          check(
            z.email().safeParse(email).success &&
              email !== p.email &&
              get("name"),
          );
          const r = await c.query(
            "insert into access_requests(workspace,issuer,email,name,department,responsibility,approved,state,actor) values($1,$2,$3,$4,$5,$6,$6,$7,$8) returning id",
            [
              area,
              issuer,
              email,
              get("name"),
              get("department"),
              role,
              cms || role === "mail_admin" || localMail()
                ? "Invited"
                : "Provisioning",
              p.id,
            ],
          );
          key = r.rows[0].id;
          if (cms || role === "mail_admin" || localMail()) await invite(key);
        } else {
          const r = (
            await c.query(
              "select * from access_requests where id=$1 and workspace=$2 and issuer=$3 for update",
              [key, area, issuer],
            )
          ).rows[0];
          check(
            r &&
              r.email !== p.email &&
              !r.seat &&
              r.expires > new Date() &&
              !["Active", "Revoked", "Declined", "Expired"].includes(r.state),
          );
          if (a === "Approve") {
            check(r.state === "Pending" && r.verified_subject);
            await c.query(
              "update access_requests set approved=$1,state=$2,actor=$3 where id=$4",
              [
                role,
                cms || role === "mail_admin" || localMail()
                  ? "Invited"
                  : "Provisioning",
                p.id,
                key,
              ],
            );
            if (cms || role === "mail_admin" || localMail()) await invite(key);
          } else if (a === "Resend") {
            check(r.state === "Invited");
            await c.query(
              "update access_requests set expires=now()+interval '7 days' where id=$1",
              [key],
            );
            await invite(key);
          } else {
            check(["Decline", "Cancel", "Retry", "Mark failed"].includes(a));
            if (["Retry", "Mark failed"].includes(a))
              check(!cms && ["Provisioning", "Failed"].includes(r.state));
            await c.query("update access_requests set state=$1 where id=$2", [
              a === "Decline"
                ? "Declined"
                : a === "Cancel"
                  ? "Revoked"
                  : a === "Retry"
                    ? "Provisioning"
                    : "Failed",
              key,
            ]);
          }
        }
        await audit(c, p.id, a + " " + area + " " + role, key);
        return;
      }
      await audit(c, p.id, a, id || box);
    });
  } catch (e) {
    redirect(
      url +
        "?error=" +
        encodeURIComponent(
          e instanceof Feedback
            ? e.message
            : "Change not saved. Check duplicate requests and current access.",
        ),
    );
  }
  redirect(url + "?updated=1");
}
