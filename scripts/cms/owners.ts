import { statSync, readFileSync } from "node:fs";
import { z } from "zod";
import { configuration } from "../../src/lib/activation";
import {
  departments,
  address,
  automated,
  enabled,
} from "../../src/workspaces/registry";
import { requireWriteTarget } from "./target";
import { transaction, database, audit } from "../../src/db/connect";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const principal = z.object({
  name: z.string().trim().min(3),
  email: z.email().toLowerCase(),
  subject: z.string().min(1),
  objectId: z.uuid(),
});
const roster = z.object({
  issuer: z.url(),
  environment: z.enum(["local", "staging", "production"]),
  tenant: z.uuid(),
  operator: z.string().min(3),
  approval: z.string().min(6),
  owners: z.array(principal).length(3),
  boxes: z.array(
    z.object({
      id: z.string().regex(/^[a-z][a-z0-9._-]{0,62}$/),
      objectId: z.uuid(),
      name: z.string().min(1),
      signature: z.string().min(3),
      evidence: z.string().min(5),
      checked: z.iso.datetime(),
      fullAccess: z.array(z.uuid()),
      sendAs: z.array(z.uuid()),
      sentCopy: z.literal(true),
    }),
  ),
  senders: z.array(
    z.object({ address: z.email(), evidence: z.string().min(5) }),
  ),
  operators: z.array(principal).default([]),
  replacement: z
    .object({
      seat: z.number().int().min(1).max(3),
      formerObjectId: z.uuid(),
      providerRevocationEvidence: z.string().min(6),
      checked: z.iso.datetime(),
    })
    .optional(),
});
async function run() {
  const file = process.argv[2]!,
    mode = process.argv[3] || "dry-run",
    cfg = configuration();
  assert(["dry-run", "apply", "reconcile"].includes(mode) && enabled());
  assert(
    (statSync(file).mode & 0o077) === 0,
    "Use a private file with mode 0600.",
  );
  const r = roster.parse(JSON.parse(readFileSync(file, "utf8")));
  assert(
    cfg.mode === r.environment &&
      r.issuer === process.env.OIDC_ISSUER &&
      r.tenant === process.env.GRAPH_TENANT_ID,
  );
  for (const key of ["name", "subject", "email", "objectId"] as const)
    assert(
      new Set(r.owners.map((x) => x[key].toLowerCase())).size === 3,
      "Three different people required",
    );
  assert(
    r.owners.every(
      (o) =>
        !r.operators.some(
          (x) => x.subject === o.subject || x.objectId === o.objectId,
        ),
    ),
  );
  if (r.replacement) {
    const revoked = r.replacement;
    const age = Date.now() - Date.parse(revoked.checked);
    assert(
      mode !== "apply" &&
        age >= 0 &&
        age < 600000 &&
        r.boxes.every(
          (b) =>
            !b.fullAccess.includes(revoked.formerObjectId) &&
            !b.sendAs.includes(revoked.formerObjectId),
        ),
      "Confirm fresh provider revocation first.",
    );
  }
  const ids = r.boxes.map((b) => b.id);
  assert(
    new Set(r.boxes.map((b) => b.objectId.toLowerCase())).size === ids.length,
    "Require distinct mailbox identities.",
  );
  assert(
    new Set(ids).size === ids.length &&
      Object.keys(departments).every((k) => ids.includes(k)),
  );
  assert(!ids.some((x) => Object.hasOwn(automated, x) || x === "notify"));
  assert(
    Object.values(automated).every((a) =>
      r.senders.some((s) => s.address === a),
    ),
  );
  for (const b of r.boxes) {
    const age = Date.now() - Date.parse(b.checked);
    assert(
      age >= 0 &&
        age < 86400000 &&
        r.owners.every(
          (p) =>
            b.fullAccess.includes(p.objectId) && b.sendAs.includes(p.objectId),
        ),
      "Fresh Exchange Full Access and Send As evidence required for each seat.",
    );
  }
  console.log(
    "Validated roster and Exchange evidence",
    r.environment,
    r.boxes.length,
    "mailboxes",
  );
  if (mode === "dry-run") return;
  requireWriteTarget("owner roster");
  await transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(191701)");
    const closed = (
      await c.query("select 1 from operations where key='bootstrap'")
    ).rowCount;
    const existing = (await c.query("select id from mailboxes")).rows;
    assert(
      existing.every((b) => ids.includes(b.id)),
      "Include all existing mailboxes.",
    );
    for (const b of r.boxes) {
      await c.query(
        "insert into operations(key,status,updated_at) values($1,$2,$3) on conflict(key) do update set status=excluded.status,updated_at=excluded.updated_at",
        ["exchange:" + b.id, b.evidence, b.checked],
      );
      await c.query(
        "insert into mailboxes values($1,$2,$3,$4,$5,'Active') on conflict(id) do update set provider_id=excluded.provider_id,state='Active'",
        [b.id, b.name, address(b.id), b.signature, b.objectId],
      );
    }
    for (const [id, email] of Object.entries(automated))
      await c.query(
        "insert into service_senders values($1,'VSGH India',true,$2) on conflict(id) do update set active=true,evidence=excluded.evidence",
        [id, r.senders.find((s) => s.address === email)!.evidence],
      );
    for (const [i, o] of [...r.owners, ...r.operators].entries()) {
      const id = (
        await c.query(
          "insert into principals(issuer,subject,email,name,graph_id) values($1,$2,$3,$4,$5) on conflict(issuer,subject) do update set graph_id=excluded.graph_id where principals.enabled and principals.email=excluded.email and (principals.graph_id is null or principals.graph_id=excluded.graph_id) returning id",
          [r.issuer, o.subject, o.email, o.name, o.objectId],
        )
      ).rows[0]?.id;
      assert(id, "Provider identity mismatch");
      if (i < 3) {
        const current = (
          await c.query("select * from owner_seats where seat=$1", [i + 1])
        ).rows[0];
        if (
          current?.suspended &&
          r.replacement?.seat === i + 1 &&
          current.replacement === id
        ) {
          assert(
            (
              await c.query(
                "select 1 from principals where id=$1 and graph_id=$2 and not enabled",
                [current.principal, r.replacement.formerObjectId],
              )
            ).rowCount,
          );
          await c.query(
            "insert into operations(key,status,updated_at) values($1,'Verified',$2) on conflict(key) do update set status='Verified',updated_at=excluded.updated_at",
            ["replace:" + current.principal + ":" + id, r.replacement.checked],
          );
          await audit(
            c,
            r.operator,
            "verified provider revocation",
            r.replacement.providerRevocationEvidence,
          );
          continue;
        }
        if (current)
          assert(
            current.principal === id && !current.suspended,
            "Use the independent replacement procedure",
          );
        else if (!closed && mode === "apply") {
          const key = randomUUID();
          await c.query(
            "insert into access_requests(id,workspace,issuer,email,name,department,responsibility,approved,seat,state,verified_subject,actor,evidence) values($1,'cms',$2,$3,$4,'Owners','Global owner','administrator',$5,'Invited',$6,$7,$8)",
            [
              key,
              r.issuer,
              o.email,
              o.name,
              i + 1,
              o.subject,
              r.operator,
              r.approval,
            ],
          );
          await c.query(
            "insert into outbox(event_kind,event_key,access_request) values('INVITE',$1,$2)",
            ["seat:" + key, key],
          );
        } else
          assert(
            (
              await c.query(
                "select 1 from access_requests where seat=$1 and state='Invited' and verified_subject=$2 and expires>now()",
                [i + 1, o.subject],
              )
            ).rowCount,
            "Bootstrap closed. Check pending enrollment.",
          );
      }
      for (const b of r.boxes) {
        const full = b.fullAccess.includes(o.objectId),
          send = b.sendAs.includes(o.objectId);
        if (i < 3)
          await c.query(
            "insert into delegations values($1,$2,true,true,$3,$4) on conflict(principal,box) do update set verified_at=excluded.verified_at,evidence=excluded.evidence,manage=true,send_as=true",
            [id, b.id, b.checked, b.evidence],
          );
        else {
          await c.query(
            "update delegations set verified_at=case when $3 and (not send_as or $4) then $5::timestamptz end,evidence=$6 where principal=$1 and box=$2",
            [id, b.id, full, send, b.checked, b.evidence],
          );
          if (full) {
            await c.query(
              "update access_requests set evidence=$3 where issuer=$1 and email=$2 and state='Invited' and workspace='mail' and split_part(approved,':',1)=$4 and (split_part(approved,':',2)<>'send' or $5)",
              [r.issuer, o.email, b.evidence, b.id, send],
            );
            const pending = await c.query(
              "update access_requests set state='Invited',verified_subject=$2,evidence=$3 where issuer=$1 and email=$4 and state='Provisioning' and workspace='mail' and split_part(approved,':',1)=$5 and (split_part(approved,':',2)<>'send' or $6) and expires>now() returning id",
              [r.issuer, o.subject, b.evidence, o.email, b.id, send],
            );
            for (const x of pending.rows)
              await c.query(
                "insert into outbox(event_kind,event_key,access_request) values('INVITE',$1,$2)",
                ["grant:" + x.id, x.id],
              );
          }
        }
        await audit(
          c,
          r.operator,
          "reconciled " + b.id + " full=" + full + " send=" + send,
          id,
        );
      }
    }
    await c.query(
      "update access_requests a set state='Provisioning',evidence=null where a.workspace='mail' and a.state='Invited' and a.approved<>'mail_admin' and not exists(select 1 from operations o where o.key='exchange:'||split_part(a.approved,':',1) and o.status=a.evidence and o.updated_at>now()-interval '24 hours')",
    );
    await c.query(
      "insert into operations(key,status) values('bootstrap' ,'Closed') on conflict do nothing",
    );
    await audit(c, r.operator, "owner roster " + mode, r.approval);
    console.log(
      "Active seats",
      (await c.query("select 1 from owner_seats where not suspended")).rowCount,
      "of 3. Invitations do not count as active.",
    );
  });
}
run()
  .catch((e) => {
    console.error(
      e instanceof assert.AssertionError
        ? e.message.slice(0, 100)
        : "Roster invalid or provisioning failed. Check private inputs and database scope.",
    );
    process.exitCode = 1;
  })
  .finally(() => process.env.DATABASE_URL && database().end());
