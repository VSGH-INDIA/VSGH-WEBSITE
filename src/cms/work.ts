import type { PoolClient } from "pg";
import type { Actor } from "./access";
import { check } from "./directory";
import { audit } from "@/db/connect";
export const stages: Record<string, string[]> = {
  NEW: ["ASSIGNED", "CONTACTED", "LOST", "CLOSED"],
  ASSIGNED: ["CONTACTED", "QUALIFIED", "LOST", "CLOSED"],
  CONTACTED: ["QUALIFIED", "LOST", "CLOSED"],
  QUALIFIED: ["QUOTED", "WON", "LOST", "CLOSED"],
  QUOTED: ["WON", "LOST"],
  WON: ["CLOSED"],
  LOST: ["CONTACTED", "CLOSED"],
  CLOSED: ["CONTACTED"],
};
export const ticketStages: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "WAITING", "RESOLVED"],
  IN_PROGRESS: ["WAITING", "RESOLVED"],
  WAITING: ["IN_PROGRESS", "RESOLVED"],
  RESOLVED: ["OPEN", "CLOSED"],
  CLOSED: ["OPEN"],
};
export const employees =
  "select id,display_name,work_email from staff where issuer=$1 and active and role in ('administrator','operator') and verified_at is not null order by display_name";
export async function work(c: PoolClient, a: Actor, f: FormData) {
  check(a.employee && ["administrator", "operator"].includes(a.role));
  const admin = a.role === "administrator",
    get = (k: string) => String(f.get(k) ?? "").trim(),
    id = get("id"),
    action = get("action"),
    version = Number(get("version")),
    status = get("status"),
    employee = get("employee") || null,
    note = get("note"),
    tenant = get("tenant");
  const required = (k: string, max = 150) => {
    const v = get(k);
    check(
      v && v.length <= max,
      "Complete " + k + " within " + max + " characters.",
    );
    return v;
  };
  const checkOwner = async () =>
    check(
      employee &&
        (
          await c.query(
            "select id from staff where id=$1 and issuer=$2 and active and role in ('operator','administrator') and verified_at is not null for share",
            [employee, process.env.OIDC_ISSUER],
          )
        ).rowCount,
      "Choose an active verified employee.",
    );
  const stale = "This record changed. Reload it before saving.";
  check(note.length <= 2400, "Shorten the note to 2400 characters.");
  if (action === "lead" || action === "convert") {
    const lead = (
      await c.query(
        "select * from enquiries where id=$1 and category<>'careers' for update",
        [id],
      )
    ).rows[0];
    check(lead && (admin || a.employee === lead.employee));
    if (action === "convert") {
      check(
        admin && ["QUALIFIED", "WON"].includes(lead.status),
        "Only a qualified or won lead can become a project.",
      );
      await checkOwner();
      const created = await c.query(
        "insert into customer_projects(lead,tenant_id,title,summary,owner_id,starts,ends,next_step) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(lead) do nothing returning id",
        [
          id,
          tenant,
          required("title"),
          required("scope", 2400),
          employee,
          get("starts") || null,
          get("ends") || null,
          get("next"),
        ],
      );
      check(created.rowCount, "A project already exists for this enquiry.");
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action,note) values($1,$2,'PROJECT_CREATED',$3)",
        [id, a.id, created.rows[0].id],
      );
    } else {
      check(lead.version === version, stale);
      const changed = lead.employee !== employee;
      check(!changed || admin, "Only administrators assign employees.");
      if (employee) await checkOwner();
      check(!changed || note, "Add a reason for reassignment.");
      check(
        status === lead.status || stages[lead.status]?.includes(status),
        "Select a valid next stage.",
      );
      check(status !== "ASSIGNED" || employee, "Choose an employee.");
      check(
        (!["LOST", "CLOSED"].includes(lead.status) && status !== "LOST") ||
          note,
        "Record the loss or reopening reason.",
      );
      const due = get("follow_up") || null;
      await c.query(
        "update enquiries set employee=$2,status=$3,follow_up=$4,version=version+1,loss_reason=case when $3='LOST' then $5 else loss_reason end where id=$1",
        [id, employee, status, due, note],
      );
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action,note,previous_owner,new_owner,due) values($1,$2,$3,$4,$5,$6,$7)",
        [id, a.id, status, note, lead.employee, employee, due],
      );
      if (changed) {
        await c.query(
          "update outbox set state='CANCELLED',failure='Reassigned' where enquiry_id=$1 and event_kind='ASSIGNMENT' and state='PENDING'",
          [id],
        );
        if (employee)
          await c.query(
            "insert into outbox(enquiry_id,event_kind,employee,event_key) values($1,'ASSIGNMENT',$2,$3)",
            [id, employee, "assignment:" + id + ":" + version],
          );
      }
    }
  } else if (action === "customer") {
    check(admin);
    const name = required("name").replace(/\s+/g, " ");
    await c.query("select pg_advisory_xact_lock(2347)");
    check(
      (
        await c.query(
          "insert into tenants(name,contact) select $1,$2 where not exists(select 1 from tenants where lower(trim(name))=lower($1))",
          [name, required("contact", 240)],
        )
      ).rowCount,
      "This organisation already exists.",
    );
  } else if (action === "project") {
    await checkOwner();
    const stage = required("stage");
    check(
      stage !== "COMPLETE" || get("completion"),
      "Supply the completion summary.",
    );
    check(
      (
        await c.query(
          "update customer_projects set stage=$1,milestones=case when $2::text='' then milestones else array_append(milestones,$2) end,next_step=$3,completion=$4,owner_id=$5,version=version+1,starts=$6,ends=$7 where id=$8 and version=$9 and ($10 or (owner_id=$11 and owner_id=$5))",
          [
            stage,
            get("milestone"),
            get("next"),
            get("completion"),
            employee,
            get("starts") || null,
            get("ends") || null,
            id,
            version,
            admin,
            a.employee,
          ],
        )
      ).rowCount,
      stale,
    );
  } else if (action === "open-ticket") {
    check(admin);
    await checkOwner();
    const t = (
      await c.query(
        "insert into tickets(tenant_id,title,category,owner_id) values($1,$2,'Support',$3) returning id",
        [tenant, required("title"), employee],
      )
    ).rows[0];
    await c.query(
      "insert into outbox(ticket_id,event_kind,employee,event_key) values($1,'TICKET',$2,$3)",
      [t.id, employee, "open:" + t.id],
    );
  } else if (action === "ticket") {
    const t = (
      await c.query("select * from tickets where id=$1 for update", [id])
    ).rows[0];
    check(
      t && (admin || (t.owner_id === a.employee && employee === a.employee)),
    );
    check(t.version === version, stale);
    await checkOwner();
    check(
      status === t.status || ticketStages[t.status]?.includes(status),
      "Select an allowed status.",
    );
    const internal = get("audience") === "internal";
    check(
      internal || get("confirm") === "on",
      "Confirm that the customer may see the reply.",
    );
    check(
      status !== "RESOLVED" || t.status === status || (!internal && note),
      "Resolve with a public explanation.",
    );
    check(
      note ||
        status !== t.status ||
        employee !== t.owner_id ||
        get("priority") !== t.priority,
      "Enter a note or change the ticket.",
    );
    await c.query(
      "update tickets set owner_id=$2,status=$3,priority=$4,resolution=case when $3='RESOLVED' and status<>'RESOLVED' then $5 when $3='OPEN' then null else resolution end,version=version+1 where id=$1",
      [id, employee, status, get("priority"), note],
    );
    if (note)
      await c.query(
        "insert into ticket_messages(ticket_id,tenant_id,actor,body,internal) values($1,$2,$3,$4,$5)",
        [id, t.tenant_id, a.id, note, internal],
      );
    if (t.status !== status || employee !== t.owner_id)
      await c.query(
        "insert into ticket_messages(ticket_id,tenant_id,actor,body,internal) values($1,$2,$3,$4,true)",
        [id, t.tenant_id, a.id, t.status + " → " + status + " · " + employee],
      );
    if (!internal || employee !== t.owner_id)
      await c.query(
        "insert into outbox(ticket_id,event_kind,employee,event_key) values($1,'TICKET',$2,$3)",
        [id, employee, "ticket:" + id + ":" + version],
      );
  } else if (action === "agreement") {
    check(admin);
    await checkOwner();
    check(
      get("starts") <= get("renewal") && get("renewal") <= get("ends"),
      "Check renewal date.",
    );
    await c.query(
      "insert into agreements(tenant_id,tier,starts,ends,renewal,owner_id) values($1,$2,$3,$4,$5,$6)",
      [
        tenant,
        required("tier"),
        get("starts"),
        get("ends"),
        get("renewal"),
        employee,
      ],
    );
  } else if (action === "visit") {
    check(
      note &&
        (
          await c.query(
            "update agreements set visits=array_append(visits,$1) where id=$2 and ($3 or owner_id=$4)",
            [
              new Date().toISOString().slice(0, 10) + " " + note,
              id,
              admin,
              a.employee,
            ],
          )
        ).rowCount,
    );
  } else if (
    action === "handover" ||
    action === "release-file" ||
    action === "withdraw-file"
  ) {
    const p = (
      await c.query(
        "select id from customer_projects where id=$1 and ($2 or owner_id=$3) for update",
        [id, admin, a.employee],
      )
    ).rows[0];
    check(p);
    if (action === "handover") {
      const file = f.get("file");
      check(
        file instanceof File && file.size > 0 && file.size <= 800000,
        "Use a PDF or text file up to 800 KB.",
      );
      const bytes = Buffer.from(await file.arrayBuffer());
      if (file.name.endsWith(".txt")) {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        check(!bytes.includes(0));
      } else
        check(
          file.name.endsWith(".pdf") &&
            bytes.subarray(0, 5).toString() === "%PDF-" &&
            bytes.subarray(-1024).includes("%%EOF") &&
            !/\/(JS|JavaScript|OpenAction|EmbeddedFile|Launch|Encrypt|RichMedia)\b/.test(
              bytes.toString("latin1"),
            ),
          "Use a plain static PDF for independent review.",
        );
      await c.query(
        "insert into handovers(project_id,version,filename,bytes,actor,state) select $1,coalesce(max(version),0)+1,$2,$3,$4,'QUARANTINED' from handovers where project_id=$1",
        [
          id,
          file.name.replace(/[^a-zA-Z0-9_. -]/g, "_").slice(0, 120),
          bytes,
          a.id,
        ],
      );
    } else {
      check(admin);
      const file = (
        await c.query("select * from handovers where project_id=$1 and id=$2", [
          id,
          get("fileId"),
        ])
      ).rows[0];
      check(
        file &&
          (action === "release-file"
            ? file.actor !== a.id &&
              file.state === "QUARANTINED" &&
              get("review") === "on"
            : file.state === "RELEASED"),
        "A second administrator must review and scan the file.",
      );
      await c.query(
        "update handovers set state='WITHDRAWN' where project_id=$1 and state='RELEASED'",
        [id],
      );
      const publish = action === "release-file";
      if (publish)
        await c.query("update handovers set state='RELEASED' where id=$1", [
          file.id,
        ]);
      await c.query(
        "update customer_projects set document_name=$1,document_bytes=$2 where id=$3",
        [publish ? file.filename : null, publish ? file.bytes : null, id],
      );
    }
  } else if (action === "retry" || action === "reconcile") {
    check(admin);
    const item = (
      await c.query("select * from outbox where id=$1 for update", [id])
    ).rows[0];
    check(item && note, "Record your provider check.");
    if (action === "retry") {
      check(
        !item.provider_id &&
          item.attempts < 8 &&
          (!item.first_attempt ||
            Date.now() - item.first_attempt.getTime() < 23 * 3600000) &&
          ["FAILED", "PENDING"].includes(item.state),
        "Check provider records before replay.",
      );
      await c.query(
        "update outbox set state='PENDING',next_attempt=now() where id=$1",
        [id],
      );
    } else {
      check(
        ["FAILED", "RECONCILE", "LEGACY_UNVERIFIED"].includes(item.state) &&
          !item.provider_id &&
          get("confirm") === "on",
        "Verify that the provider has no accepted send.",
      );
      await c.query(
        "update outbox set state='PENDING',first_attempt=null,attempts=0,envelope_hash=null,next_attempt=now(),failure=null where id=$1",
        [id],
      );
    }
    if (item.enquiry_id)
      await c.query(
        "insert into enquiry_events(enquiry_id,actor,action,note) values($1,$2,$3,$4)",
        [item.enquiry_id, a.id, action, note],
      );
  } else throw Error();
  await audit(c, a.id, action, id || tenant || "operations");
}
