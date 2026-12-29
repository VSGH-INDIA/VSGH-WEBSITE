import { configuration } from "@/lib/activation";
import { createHash, randomUUID } from "node:crypto";
import type { ContactEnquiry } from "@/lib/contact-validation";
import { database, transaction } from "@/db/connect";
import { enabled, address as department, route } from "@/workspaces/registry";
export class DuplicateConflict extends Error {}
export async function receive(input: ContactEnquiry) {
  const { requestKey, website, turnstileToken, formStartedAt, ...details } =
    input;
  void website;
  void turnstileToken;
  void formStartedAt;
  const hash = createHash("sha256")
      .update(JSON.stringify(details))
      .digest("hex"),
    key = requestKey ?? randomUUID();
  return transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtextextended($1,9201))", [
      key,
    ]);
    const prior = (
      await c.query("SELECT id,hash FROM enquiries WHERE request_key=$1", [key])
    ).rows[0];
    if (prior) {
      if (prior.hash !== hash) throw new DuplicateConflict();
      return prior.id as string;
    }
    const source = input.sourcePath
      ? (
          await c.query(
            "select d.id,r.payload->>'title' title from documents d join revisions r on r.document_id=d.id and r.version=d.published where (d.path=$1 or exists(select 1 from route_aliases where document_id=d.id and path=$1)) and d.kind in ('service','industry') and (r.payload->>'listed')='true' and r.payload->>'readiness' in ('ENQUIRY_ONLY','AVAILABLE') and coalesce(nullif(r.payload->>'expiresOn',''),'9999-12-31')>=to_char(now() at time zone 'UTC','YYYY-MM-DD') for share of d",
            [input.sourcePath],
          )
        ).rows[0]
      : null;
    if (input.sourcePath && !source) throw new DuplicateConflict();
    const notice = (
      await c.query(
        "select published from documents where path='/privacy' and published is not null for share",
      )
    ).rows[0];
    if (!notice && !configuration().local)
      throw Error("Privacy release unavailable");
    const inserted = await c.query(
      "INSERT INTO enquiries(request_key,hash,category,details,notice,source_id,source_title) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(request_key) DO NOTHING RETURNING id",
      [
        key,
        hash,
        input.enquiryType,
        details,
        notice ? "privacy:" + notice.published : "local-fixture",
        source?.id,
        source?.title,
      ],
    );
    if (!inserted.rowCount) {
      const existing = await c.query(
        "SELECT id,hash FROM enquiries WHERE request_key=$1",
        [key],
      );
      if (existing.rows[0]?.hash !== hash) throw new DuplicateConflict();
      return existing.rows[0].id as string;
    }
    const id = inserted.rows[0].id;
    await c.query(
      "INSERT INTO outbox(enquiry_id,event_key) VALUES($1::uuid,'intake:'||$1::uuid::text)",
      [id],
    );
    if (
      enabled() &&
      !/@(?:notify\.)?vsghindia\.com$/i.test(input.email) &&
      !/^((no-?reply)|postmaster|mailer-daemon)@/i.test(input.email)
    ) {
      const cap = await c.query(
        "INSERT INTO rate_windows(key,started,count) VALUES($1,now(),1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_windows.started<now()-interval '1 hour' THEN 1 ELSE rate_windows.count+1 END,started=CASE WHEN rate_windows.started<now()-interval '1 hour' THEN now() ELSE rate_windows.started END RETURNING count",
        ["receipt-" + hashText(input.email.toLowerCase())],
      );
      if (cap.rows[0].count <= 5)
        await c.query(
          "insert into outbox(enquiry_id,event_kind,event_key) values($1,'RECEIPT',$2)",
          [id, "receipt:" + id],
        );
    }
    await c.query(
      "INSERT INTO enquiry_events(enquiry_id,actor,action) VALUES($1,'public','RECEIVED')",
      [id],
    );
    return id as string;
  });
}
export async function databaseLimit(key: string) {
  const {
    rows: [r],
  } = await database().query(
    "INSERT INTO rate_windows(key,started,count) VALUES($1,now(),1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_windows.started<now()-interval '10 minutes' THEN 1 ELSE rate_windows.count+1 END,started=CASE WHEN rate_windows.started<now()-interval '10 minutes' THEN now() ELSE rate_windows.started END RETURNING count",
    [key],
  );
  return r.count <= 5;
}
import type { PoolClient } from "pg";
import { companyEmail } from "@/lib/activation";
export type Notification = {
  reference: string;
  kind: string;
  workspace?: string;
  footer?: string;
  title?: string;
  recipient: string;
};
const hashText = (s: string) => createHash("sha256").update(s).digest("hex");
const events: Record<string, string> = {
  "email.bounced": "BOUNCED",
  "email.failed": "FAILED",
  "email.suppressed": "SUPPRESSED",
  "email.delivered": "DELIVERED_TO_MAIL_SERVER",
  "email.delivery_delayed": "DELAYED",
  "email.complained": "COMPLAINT",
};
async function reconcile(c: PoolClient, provider: string) {
  const list = (
    await c.query("select event_type from mail_events where provider_id=$1", [
      provider,
    ])
  ).rows.map((r) => r.event_type);
  const state = [
    "COMPLAINT",
    "BOUNCED",
    "SUPPRESSED",
    "FAILED",
    "DELIVERED_TO_MAIL_SERVER",
    "DELAYED",
  ].find((s) => list.includes(s));
  if (state)
    await c.query(
      "update outbox set state=$2,updated_at=now(),failure=case when $2 in ('FAILED','COMPLAINT','BOUNCED','SUPPRESSED') then 'Provider reported a delivery issue' end where provider_id=$1",
      [provider, state],
    );
  if (
    list.includes("COMPLAINT") ||
    list.includes("BOUNCED") ||
    list.includes("SUPPRESSED")
  )
    await c.query(
      "insert into suppressions(address_hash) select recipient_hash from outbox where provider_id=$1 and recipient_hash is not null on conflict do nothing",
      [provider],
    );
}
export async function recordDelivery(
  id: string,
  provider: string,
  type: string,
  at: Date,
) {
  if (!Object.hasOwn(events, type) || !provider || !id) return;
  await transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtextextended($1,771))", [
      provider,
    ]);
    const added = await c.query(
      "insert into mail_events(event_id,provider_id,event_type,occurred_at) values($1,$2,$3,$4) on conflict do nothing",
      [id, provider, events[type], at],
    );
    if (added.rowCount) await reconcile(c, provider);
  });
}
export async function dispatch(
  send: (
    input: ContactEnquiry,
    key: string,
    job: Notification,
  ) => Promise<{ ok: boolean; id?: string }>,
) {
  const db = database(),
    lease = randomUUID(),
    cfg = configuration();
  const item = (
    await db.query(
      `WITH due AS (SELECT id FROM outbox WHERE state IN ('PENDING','SENDING') AND next_attempt<=now() AND NOT EXISTS(SELECT 1 FROM operations WHERE key='isolation' AND status='HOLD') ORDER BY next_attempt FOR UPDATE SKIP LOCKED LIMIT 1)
UPDATE outbox o SET state='SENDING',lease=$1,attempts=attempts+1,updated_at=now(),first_attempt=coalesce(first_attempt,now()),next_attempt=now()+interval '3 minutes' FROM due WHERE o.id=due.id RETURNING o.*`,
      [lease],
    )
  ).rows[0];
  if (!item) return "EMPTY";
  const r = (
    await db.query(
      `select a.email,a.state invite_state,a.workspace,a.approved,e.details,e.source_title,s.work_email,s.verified_at,s.active,s.issuer,s.role,
case when o.event_kind='TICKET' then t.owner_id=o.employee else e.employee=o.employee end current_owner
from outbox o left join access_requests a on a.id=o.access_request left join enquiries e on e.id=o.enquiry_id left join tickets t on t.id=o.ticket_id left join staff s on s.id=o.employee where o.id=$1`,
      [item.id],
    )
  ).rows[0];
  const employee =
    item.employee &&
    (!r.active ||
      !r.verified_at ||
      !r.current_owner ||
      r.issuer !== process.env.OIDC_ISSUER ||
      !["administrator", "operator"].includes(r.role) ||
      (!cfg.local && !companyEmail(r.work_email)));
  const modern = enabled(),
    recipientBox = route(r.details?.enquiryType || "other");
  const sender =
    item.event_kind === "RECEIPT" ||
    (item.event_kind === "TEST" && item.service_target === "enquiries")
      ? "enquiries"
      : "notifications";
  const template = modern
    ? (await db.query("select * from service_senders where id=$1", [sender]))
        .rows[0]
    : null;
  const target =
    item.event_kind === "RECEIPT"
      ? r.details?.email
      : item.event_kind === "INVITE"
        ? r.email
        : item.event_kind === "TEST"
          ? process.env.MAIL_TEST_RECIPIENT
          : item.event_kind === "SECURITY"
            ? item.service_target
            : item.employee
              ? r.work_email
              : department(recipientBox);
  const recipient = modern
    ? (cfg.staging ? process.env.STAGING_RECIPIENT : target) || ""
    : (cfg.local
        ? "capture@example.invalid"
        : cfg.staging || !item.employee
          ? process.env.CONTACT_TO_EMAIL
          : r.work_email) || "";
  const job = {
    reference:
      item.enquiry_id ?? item.ticket_id ?? item.access_request ?? item.id,
    workspace: r.workspace || item.service_target,
    footer: template?.footer,
    kind: item.event_kind,
    title: r.approved || r.source_title,
    recipient,
  };
  const fingerprint = hashText(
    JSON.stringify([
      1,
      job,
      process.env.CONTACT_FROM_EMAIL,
      process.env.AUTH_URL,
      process.env.ALLOW_CUSTOMER_REPLY,
    ]),
  );
  const address = hashText(recipient.toLowerCase());
  let state = "PENDING",
    failure: string | null = "Transport unavailable",
    provider: string | undefined;
  if (
    employee ||
    (item.event_kind === "INVITE" && r.invite_state !== "Invited")
  ) {
    state = "CANCELLED";
    failure = "Assignment changed or inactive";
  } else if (modern && (!recipient || !template?.active)) {
    failure = "Sender or recipient unavailable";
  } else if (
    Date.now() - item.first_attempt.getTime() > 23 * 3600000 ||
    item.attempts > 8 ||
    (item.envelope_hash && item.envelope_hash !== fingerprint)
  ) {
    state = "RECONCILE";
    failure = "Verify prior attempts and routing before replay";
  } else if (
    (
      await db.query("select 1 from suppressions where address_hash=$1", [
        address,
      ])
    ).rowCount
  ) {
    state = "SUPPRESSED";
    failure = "Recipient suppressed";
  } else {
    await db.query(
      "update outbox set envelope_hash=$2,recipient_hash=$3 where lease=$1",
      [lease, fingerprint, address],
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        send(r.details, item.id, job),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error()), 8000);
        }),
      ]);
      if (result.ok && result.id) {
        provider = result.id;
        state = "PROVIDER_ACCEPTED";
        failure = null;
      }
    } catch {
      failure = "Ambiguous provider response";
    } finally {
      clearTimeout(timer);
    }
    if (!provider && item.attempts >= 8) state = "RECONCILE";
  }
  return transaction(async (c) => {
    if (provider)
      await c.query("select pg_advisory_xact_lock(hashtextextended($1,771))", [
        provider,
      ]);
    const changed = await c.query(
      "update outbox set state=$1,failure=$2,provider_id=$3,accepted_at=case when $3::text is not null then now() end,lease=null,updated_at=now(),next_attempt=now()+$4*interval '1 minute' where id=$5 and lease=$6",
      [
        state,
        failure,
        provider,
        Math.min(120, 2 ** item.attempts),
        item.id,
        lease,
      ],
    );
    if (!changed.rowCount) return "LEASE_EXPIRED";
    if (provider) await reconcile(c, provider);
    if (item.enquiry_id)
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action) values($1,'notification-worker',$2)",
        [item.enquiry_id, state],
      );
    return state;
  });
}
