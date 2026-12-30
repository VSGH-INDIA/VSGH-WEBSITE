import Link from "next/link";
import { database, transaction, audit } from "@/db/connect";
import type { Actor } from "@/cms/access";
import { employees, stages, ticketStages } from "@/cms/work";
import { roles } from "@/cms/directory";
import { configuration, intakeReady } from "@/lib/activation";
import { AdminForm, EmployeePicker } from "./forms";
import type { ReactNode } from "react";
type Query = Record<string, string | undefined>;
type Row = Record<string, string>;
function Form({
  action,
  id,
  version,
  children,
  label,
}: {
  action: string;
  id?: string;
  version?: number;
  children?: ReactNode;
  label?: string;
}) {
  return (
    <AdminForm label={label}>
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="id" value={id ?? ""} />
      <input type="hidden" name="version" value={version ?? 0} />
      {children}
    </AdminForm>
  );
}
function Text({
  name,
  label,
  optional = false,
  value,
  type = "text",
}: {
  name: string;
  label: string;
  optional?: boolean;
  value?: string;
  type?: string;
}) {
  return (
    <label>
      {label}
      <input
        type={type}
        name={name}
        defaultValue={value}
        required={!optional}
      />
    </label>
  );
}
function Select({
  name,
  label,
  values,
  value,
}: {
  name: string;
  label: string;
  values: string[];
  value?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
const day = (d: Date) =>
  d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " IST";
const sections = [
  "users",
  "customers",
  "work",
  "support",
  "enquiries",
  "notifications",
];
export const operations = sections;
export async function Workspace({
  a,
  page,
  q,
}: {
  a: Actor;
  page: string;
  q: Query;
}) {
  const db = database(),
    admin = a.role === "administrator",
    issuer = process.env.OIDC_ISSUER,
    params = [admin, a.employee],
    query = (q.find ?? "").slice(0, 100);
  const staff = (await db.query(employees, [issuer])).rows;
  const employee = (value?: string, optional = false) =>
    admin ? (
      <EmployeePicker
        key={value ?? "unassigned"}
        initial={value}
        people={staff}
        optional={optional}
      />
    ) : (
      <input type="hidden" name="employee" value={a.employee} />
    );
  const search = (
    <form>
      <Text name="find" label="Search" optional value={query} />
      <button>Search records</button>
    </form>
  );
  if (page === "users" && admin) {
    const people = (
      await db.query(
        "select id,display_name,work_email,role,active,updated_at from staff where issuer=$1 order by display_name",
        [issuer],
      )
    ).rows;
    const invites = await db.query(
      "select i.id,i.email,i.role,i.expires,t.name from invitations i left join tenants t on t.id=i.tenant_id where i.issuer=$1",
      [issuer],
    );
    return (
      <>
        <h1>Staff access</h1>
        <p>
          Sign in again before changing privileges. Invitations expire in 72
          hours. Share the sign-in link through your verified company channel.
          The provider must verify the invited address and MFA.
        </p>
        <Form action="invite-staff" label="Invite employee">
          <Text label="Full name" name="display" />
          <Text label="Work email" type="email" name="email" />
          <Select name="role" label="Role" values={roles} value="operator" />
        </Form>
        {invites.rows.map((i) => (
          <article key={i.id}>
            {i.email} · {i.role ?? i.name} · expires {day(i.expires)}
            <Form action="cancel-invite" id={i.id} label="Cancel invitation" />
          </article>
        ))}
        {people.map((s) => (
          <article key={s.id}>
            <h2>{s.display_name ?? "Awaiting verified sign-in"}</h2>
            {s.work_email} · {s.role} · {s.active ? "Active" : "Inactive"} ·{" "}
            {day(s.updated_at)}
            {s.id !== a.employee && (
              <Form
                action="staff"
                id={s.id}
                label="Update access and revoke sessions"
              >
                <Select
                  label="Role"
                  name="role"
                  values={roles}
                  value={s.role}
                />
                <label>
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={s.active}
                  />
                  Active
                </label>
              </Form>
            )}
          </article>
        ))}
      </>
    );
  }
  if (page === "notifications" && admin) {
    const cfg = configuration(),
      health = await db.query("select * from operations order by key"),
      items = await db.query(
        "select *,extract(epoch from now()-created_at)::int/60 age from outbox order by (state in ('RECONCILE','FAILED','COMPLAINT','BOUNCED','SUPPRESSED','LEGACY_UNVERIFIED')) desc,created_at desc limit 101 offset $1",
        [Math.max(0, Math.min(10000, Math.floor(Number(q.page) || 0))) * 100],
      );
    const totals = (
      await db.query(
        "select state,count(*) n,min(created_at) oldest from outbox group by state",
      )
    ).rows;
    return (
      <>
        <h1>Notification health</h1>
        <p>
          {cfg.mode} · Database connected · Intake{" "}
          {(await intakeReady()) ? "open" : "closed"} · Identity{" "}
          {cfg.identity ? "configured" : "missing"} · Mail{" "}
          {cfg.local && process.env.LOCAL_CAPTURE === "true"
            ? "captured locally · external delivery off"
            : cfg.mail
              ? "configured"
              : "disabled"}{" "}
          · Portal {cfg.portal ? "on" : "off"}
        </p>
        {!health.rows.some((r) => r.key === "worker") && (
          <p>No worker heartbeat yet. Check the worker service.</p>
        )}
        {health.rows.map((r) => (
          <p key={r.key}>
            {r.key} · {r.status} · {day(r.updated_at)}
          </p>
        ))}
        {totals.map((r) => (
          <p key={r.state}>
            {r.state} · {r.n} · Oldest {day(r.oldest)}
          </p>
        ))}
        <p>
          Provider acceptance does not confirm inbox receipt. Inspect delivery
          events before retrying. Review bounces with the mailbox administrator.
        </p>
        {Number(q.page) > 0 && (
          <Link href={"/admin/notifications?page=" + (Number(q.page) - 1)}>
            Previous events
          </Link>
        )}
        {items.rows.length > 100 && (
          <Link
            href={"/admin/notifications?page=" + ((Number(q.page) || 0) + 1)}
          >
            Older events
          </Link>
        )}
        {items.rows.slice(0, 100).map((r) => (
          <article key={r.id}>
            <h2>
              {r.event_kind} · {r.state}
            </h2>
            <p>
              {r.enquiry_id ?? r.ticket_id} · {r.age} minutes · {r.attempts}{" "}
              attempts · {r.failure}
            </p>
            <p>Provider reference {r.provider_id ?? "pending"}</p>
            {!r.provider_id &&
              ["PENDING", "RECONCILE", "FAILED", "LEGACY_UNVERIFIED"].includes(
                r.state,
              ) && (
                <Form
                  id={r.id}
                  action={r.state === "PENDING" ? "retry" : "reconcile"}
                  label="Queue checked event"
                >
                  <Text name="note" label="Reason and provider check" />
                  <label>
                    <input type="checkbox" name="confirm" required />I verified
                    no prior acceptance
                  </label>
                </Form>
              )}
          </article>
        ))}
      </>
    );
  }
  const orgs = admin
    ? (await db.query("select * from tenants order by name")).rows
    : [];
  const org = (
    <label>
      Organisation
      <select name="tenant" required>
        <option value="">Choose customer</option>
        {orgs.map((t) => (
          <option value={t.id} key={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
  const dates = (r?: Row) => (
    <>
      <Text
        name="starts"
        label="Start date"
        type="date"
        value={r?.starts}
        optional
      />
      <Text name="ends" label="End date" type="date" value={r?.ends} optional />
    </>
  );
  if (page === "enquiries" || page === "dashboard") {
    const filters: Record<string, string> = {
      New: "e.status='NEW'",
      Unassigned: "e.employee is null and e.status<>'CLOSED'",
      "My work": "e.employee=$2",
      "Due today":
        "e.follow_up=(now() at time zone 'Asia/Kolkata')::date and e.status<>'CLOSED'",
      Overdue:
        "e.follow_up<(now() at time zone 'Asia/Kolkata')::date and e.status<>'CLOSED'",
      "Notification issues":
        "exists(select 1 from outbox o where o.enquiry_id=e.id and o.state in ('DELAYED','FAILED','COMPLAINT','BOUNCED','SUPPRESSED','RECONCILE','LEGACY_UNVERIFIED'))",
    };
    const scope =
      " from enquiries e where e.category<>'careers' and ($1::boolean or e.employee=$2)";
    const counts = (
      await db.query(
        "select " +
          Object.values(filters)
            .map((s, i) => "count(*) filter(where " + s + ") n" + i)
            .join(",") +
          scope,
        params,
      )
    ).rows[0];
    const links = (
      <div className="work-links">
        {Object.keys(filters).map((name, i) => (
          <Link
            href={"/admin/enquiries?filter=" + encodeURIComponent(name)}
            key={name}
          >
            {name} · {counts["n" + i]}
          </Link>
        ))}
      </div>
    );
    if (page === "dashboard")
      return (
        <>
          <h2>Today’s work</h2>
          {links}
          {admin && (
            <Link href="/admin/notifications">
              Delivery health · Intake{" "}
              {(await intakeReady()) ? "open" : "closed"}
            </Link>
          )}
        </>
      );
    const offset =
      Math.max(0, Math.min(1000000, Math.floor(Number(q.page) || 0))) * 25;
    const records = await transaction(async (c) => {
      await audit(c, a.id, "enquiries-read", "queue");
      return c.query(
        "select e.*,e.follow_up::text due,(select display_name from staff where id=e.employee) owner,(select state from outbox where enquiry_id=e.id and event_kind='INTAKE') delivery,(select id from customer_projects where lead=e.id) project" +
          scope +
          " and " +
          (Object.hasOwn(filters, q.filter ?? "")
            ? filters[q.filter!]
            : "true") +
          " and ($3='' or e.id::text=$3) and ($4='' or e.status=$4) and concat_ws(' ',e.id,e.source_title,e.details->>'name',e.details->>'organization',e.details->>'email') ilike $5 order by e.created_at " +
          (q.sort === "oldest" ? "asc" : "desc") +
          ",e.id limit 26 offset $6",
        [...params, q.id ?? "", q.status ?? "", "%" + query + "%", offset],
      );
    });
    const url = (n: number) =>
      "/admin/enquiries?" +
      new URLSearchParams({
        find: query,
        filter: q.filter ?? "",
        sort: q.sort ?? "",
        page: String(n),
        status: q.status ?? "",
      });
    return (
      <>
        <h1>Enquiries</h1>
        {links}
        {q.filter && Object.hasOwn(filters, q.filter) && (
          <p>
            Queue · {q.filter} ·{" "}
            <Link href="/admin/enquiries">Show all enquiries</Link>
          </p>
        )}
        <form>
          {q.filter && Object.hasOwn(filters, q.filter) && (
            <input type="hidden" name="filter" value={q.filter} />
          )}
          <Text
            label="Search name, company, email or reference"
            name="find"
            optional
            value={query}
          />
          <Select
            label="Stage"
            name="status"
            values={["", ...Object.keys(stages)]}
            value={q.status}
          />
          <Select
            label="Order"
            name="sort"
            values={["newest", "oldest"]}
            value={q.sort}
          />
          <button>Find leads</button>
        </form>
        <form method="post" action="/admin/export">
          <button>Export private enquiries</button>
        </form>
        {!records.rowCount && <p>No matching enquiries in your queue.</p>}
        {await Promise.all(
          records.rows.slice(0, 25).map(async (r) => {
            const d = r.details;
            const history = q.id
              ? (
                  await db.query(
                    "select ev.*,s.display_name old_name,n.display_name new_name,u.name actor_name,ev.due::text AS due_date from enquiry_events ev left join staff s on s.id=ev.previous_owner left join staff n on n.id=ev.new_owner left join users u on u.id::text=ev.actor where ev.enquiry_id=$1 order by ev.id",
                    [r.id],
                  )
                ).rows
              : [];
            return (
              <article key={r.id}>
                <h2>
                  <Link href={"/admin/enquiries?id=" + r.id}>
                    {d.organization} · {r.category}
                  </Link>
                </h2>
                <p>
                  {r.id} · {day(r.created_at)} · {r.status} ·{" "}
                  {r.owner ?? "Unassigned"} · {r.due ?? "No follow-up"} ·{" "}
                  {r.delivery}
                </p>
                {q.id && (
                  <>
                    <p>
                      {d.name} · {d.email} · {d.country}
                    </p>
                    <p>
                      {r.source_title} {d.sourcePath} · {d.partner}
                    </p>
                    <p>{d.message}</p>
                    {Object.entries(d.project ?? {}).map(([k, v]) =>
                      v ? (
                        <p key={k}>
                          {k} · {String(v)}
                        </p>
                      ) : null,
                    )}
                    <p>
                      Consent {d.consent ? "given" : "unrecorded"} · {r.notice}
                    </p>
                    <Form
                      action="lead"
                      id={r.id}
                      version={r.version}
                      label="Save lead"
                    >
                      <Select
                        name="status"
                        label="Stage"
                        values={[r.status, ...(stages[r.status] ?? [])]}
                      />
                      {employee(r.employee, true)}
                      <Text
                        type="date"
                        name="follow_up"
                        value={r.due}
                        label="Follow-up date (IST)"
                        optional
                      />
                      <label>
                        Internal note or reason
                        <textarea name="note" maxLength={2400} />
                      </label>
                    </Form>
                    {admin && r.assigned && !r.employee && (
                      <p>Check legacy assignment · {r.assigned}</p>
                    )}
                    {admin && r.status === "CLOSED" && !r.project && (
                      <Form
                        action="erase"
                        id={r.id}
                        label="Erase closed enquiry"
                      >
                        <Text
                          label="Confirm reference after retention review"
                          name="confirmation"
                        />
                      </Form>
                    )}
                    {r.project ? (
                      <Link href={"/admin/work?id=" + r.project}>
                        Open project
                      </Link>
                    ) : (
                      admin &&
                      ["QUALIFIED", "WON"].includes(r.status) && (
                        <Form action="convert" id={r.id} label="Create project">
                          {org}
                          {employee(r.employee)}
                          <Text name="title" label="Project name" />
                          <Text
                            name="scope"
                            label="Agreed customer-facing scope"
                          />
                          {dates()}
                          <Text name="next" label="Next step" />
                        </Form>
                      )
                    )}
                    <h3>Activity</h3>
                    {history.map((h) => (
                      <p key={h.id}>
                        {day(h.created_at)} · {h.actor_name ?? h.actor} ·{" "}
                        {h.action} · {h.old_name} → {h.new_name} {h.due_date}{" "}
                        {h.note}
                      </p>
                    ))}
                  </>
                )}
              </article>
            );
          }),
        )}
        {offset > 0 && <Link href={url(offset / 25 - 1)}>Previous page</Link>}
        {records.rows.length > 25 && (
          <Link href={url(offset / 25 + 1)}>Next page</Link>
        )}
      </>
    );
  }
  if (page === "customers" && admin) {
    const members = (
      await db.query(
        'select m.id,m.tenant_id,m.manager,u.name from memberships m left join accounts ac on ac."providerAccountId"=m.subject and ac.provider=$2 left join users u on u.id=ac."userId" where m.issuer=$1',
        [issuer, (await import("@/cms/access")).providerId(issuer!)],
      )
    ).rows;
    const agreements = (
      await db.query(
        "select g.*,g.renewal::text due, g.renewal between (now() at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date+30 upcoming,s.display_name from agreements g left join staff s on s.id=g.owner_id order by renewal",
      )
    ).rows;
    return (
      <>
        <h1>Customers</h1>
        {search}
        <Form action="customer" label="Create organisation">
          <Text label="Organisation name" name="name" />
          <Text label="Nominated contact" name="contact" />
        </Form>
        {orgs
          .filter((o) => o.name.toLowerCase().includes(query.toLowerCase()))
          .map((o) => (
            <article key={o.id}>
              <h2>{o.name}</h2>
              <p>{o.contact}</p>
              {members
                .filter((m) => m.tenant_id === o.id)
                .map((m) => (
                  <Form
                    action="remove-member"
                    id={m.id}
                    key={m.id}
                    label="Revoke membership"
                  >
                    {m.name ?? "Pending sign-in"} ·{" "}
                    {m.manager ? "Manager" : "Member"}
                  </Form>
                ))}
              <Form action="invite-member" label="Invite member">
                <input type="hidden" name="tenant" value={o.id} />
                <Text name="display" label="Customer name" />
                <Text type="email" name="email" label="Verified email" />
                <label>
                  <input type="checkbox" name="manager" />
                  Customer manager
                </label>
              </Form>
              {agreements
                .filter((g) => g.tenant_id === o.id)
                .map((g) => (
                  <Form
                    key={g.id}
                    action="visit"
                    id={g.id}
                    label="Record visit"
                  >
                    <p>
                      {g.tier} · Renewal {g.due}{" "}
                      {g.upcoming ? "· Due within 30 days" : ""} ·{" "}
                      {g.display_name} · {g.visits.join(" · ")}
                    </p>
                    <Text name="note" label="Customer-visible visit" />
                  </Form>
                ))}
              <details>
                <summary>Add agreement</summary>
                <Form action="agreement" label="Record agreement">
                  <input type="hidden" name="tenant" value={o.id} />
                  {employee()}
                  <Text name="tier" label="Agreed coverage" />
                  {dates()}
                  <Text name="renewal" label="Renewal" type="date" />
                </Form>
              </details>
            </article>
          ))}
      </>
    );
  }
  if (page === "work") {
    const rows = (
      await db.query(
        "select p.*,p.starts::text,p.ends::text,t.name,case when s.active and s.role in ('administrator','operator') then s.display_name else 'Reassignment required' end display_name from customer_projects p join tenants t on t.id=p.tenant_id left join staff s on s.id=p.owner_id where ($1 or p.owner_id=$2) and ($3='' or p.id::text=$3) and concat_ws(' ',p.title,t.name) ilike $4 order by p.title",
        [...params, q.id ?? "", "%" + query + "%"],
      )
    ).rows;
    return (
      <>
        <h1>Projects</h1>
        {search}
        <p>
          Start a project from a qualified or won enquiry. Share only agreed
          scope and progress.
        </p>
        {await Promise.all(
          rows.map(async (r) => (
            <article key={r.id}>
              <h2>
                {r.title} · {r.name}
              </h2>
              <p>
                {r.summary} · {r.display_name} · {r.milestones.join(" · ")}
              </p>
              {r.lead && admin && (
                <Link href={"/admin/enquiries?id=" + r.lead}>
                  Lead {r.lead}
                </Link>
              )}
              <Form
                action="project"
                id={r.id}
                version={r.version}
                label="Update project"
              >
                {employee(r.owner_id)}
                <Select
                  name="stage"
                  label="Project stage"
                  values={["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETE"]}
                  value={r.stage}
                />
                {dates(r)}
                <Text name="milestone" label="New milestone" optional />
                <Text
                  name="next"
                  label="Next step"
                  value={r.next_step}
                  optional
                />
                <Text
                  name="completion"
                  label="Completion summary"
                  value={r.completion}
                  optional
                />
              </Form>
              <Form action="handover" id={r.id} label="Upload for review">
                <label>
                  Private PDF or text, 800 KB maximum
                  <input name="file" type="file" required accept=".txt,.pdf" />
                </label>
              </Form>
              {(
                await db.query(
                  "select id,actor,version,state,filename from handovers where project_id=$1 order by version desc",
                  [r.id],
                )
              ).rows.map((h) => (
                <div key={h.id}>
                  <Link prefetch={false} href={"/admin/files/" + h.id}>
                    {h.filename} · v{h.version} · {h.state}
                  </Link>
                  {admin &&
                    h.state !== "WITHDRAWN" &&
                    (h.state === "RELEASED" || h.actor !== a.id) && (
                      <Form
                        id={r.id}
                        action={
                          h.state === "RELEASED"
                            ? "withdraw-file"
                            : "release-file"
                        }
                        label={
                          h.state === "RELEASED"
                            ? "Withdraw file"
                            : "Release to customer"
                        }
                      >
                        <input type="hidden" name="fileId" value={h.id} />
                        {h.state === "QUARANTINED" && (
                          <label>
                            <input name="review" type="checkbox" required />I
                            reviewed and scanned this file
                          </label>
                        )}
                      </Form>
                    )}
                </div>
              ))}
            </article>
          )),
        )}
        {!rows.length && <p>No projects in your scope.</p>}
      </>
    );
  }
  const tickets = (
    await db.query(
      "select t.*,o.name,case when s.active and s.role in ('administrator','operator') then s.display_name when t.owner_id is null then 'Unassigned' else 'Reassignment required' end display_name from tickets t join tenants o on o.id=t.tenant_id left join staff s on s.id=t.owner_id where ($1 or t.owner_id=$2) and ($3='' or t.id::text=$3) and ($4='' or t.status=$4) and concat_ws(' ',t.title,t.id,o.name) ilike $5 order by t.created_at desc",
      [...params, q.id ?? "", q.status ?? "", "%" + query + "%"],
    )
  ).rows;
  return (
    <>
      <h1>Support</h1>
      <form>
        <Text name="find" label="Find ticket" optional value={query} />
        <Select
          name="status"
          label="Filter status"
          values={["", ...Object.keys(ticketStages)]}
          value={q.status}
        />
        <button>Filter tickets</button>
      </form>
      {admin && (
        <Form action="open-ticket" label="Open ticket">
          {org}
          {employee()}
          <Text label="Subject" name="title" />
        </Form>
      )}
      {!tickets.length && <p>No tickets in this queue.</p>}
      {await Promise.all(
        tickets.map(async (t) => (
          <article key={t.id}>
            <h2>
              {t.name} · {t.title}
            </h2>
            <p>
              {t.id} · {t.display_name ?? "Unassigned"} · {t.status}
            </p>
            {(
              await db.query(
                "select * from ticket_messages where tenant_id=$1 and ticket_id=$2 order by created_at",
                [t.tenant_id, t.id],
              )
            ).rows.map((m) => (
              <p key={m.id} className={m.internal ? "internal-note" : ""}>
                <strong>
                  {m.internal ? "Internal note" : "Customer conversation"}
                </strong>{" "}
                · {day(m.created_at)} · {m.body}
              </p>
            ))}
            <Form
              action="ticket"
              id={t.id}
              version={t.version}
              label="Update ticket"
            >
              {employee(t.owner_id)}
              <Select
                name="status"
                label="Ticket status"
                values={[t.status, ...(ticketStages[t.status] ?? [])]}
              />
              <Select
                name="priority"
                label="Priority"
                values={["NORMAL", "HIGH", "URGENT"]}
                value={t.priority}
              />
              <label>
                Audience
                <select name="audience">
                  <option value="internal">Internal note</option>
                  <option value="public">Reply to customer</option>
                </select>
              </label>
              <label>
                Message
                <textarea name="note" />
              </label>
              <label>
                <input name="confirm" type="checkbox" />
                Confirm public reply in the customer portal
              </label>
            </Form>
          </article>
        )),
      )}
    </>
  );
}
