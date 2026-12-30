import Link from "next/link";
import { database } from "@/db/connect";
import { type Person, localMail } from "./permissions";
import { accessAction } from "./access-actions";
import { roles } from "@/cms/directory";
import { automated, nowIndia } from "./registry";
export async function People({
  p,
  cms = false,
  q,
}: {
  p: Person;
  cms?: boolean;
  q: Record<string, string | undefined>;
}) {
  const db = database(),
    area = cms ? "cms" : "mail",
    issuer = process.env.OIDC_ISSUER;
  const seats = (
    await db.query(
      "select s.*,p.name,r.name candidate from seat_register s left join principals p on p.id=s.principal left join principals r on r.id=s.replacement order by position",
    )
  ).rows;
  const boxes = (await db.query("select * from mailboxes order by name")).rows;
  const rights = (
    await db.query(
      "select d.*,p.name,p.last_login,s.seat from delegations d join principals p on p.id=d.principal left join owner_seats s on s.principal=p.id where p.enabled and p.issuer=$1",
      [issuer],
    )
  ).rows;
  const requests = (
    await db.query(
      "select * from access_requests where issuer=$1 and workspace=$2 order by created_at desc limit 100",
      [issuer, area],
    )
  ).rows;
  const senders = (await db.query("select * from service_senders")).rows;
  const status = (
    await db.query(
      "select (select max(checked) from mail_sync) synced,(select min(created_at) from outbox where state='PENDING') oldest,(select count(*) from outbox where state='PENDING') pending,(select count(*) from outbox where state in ('FAILED','COMPLAINT','BOUNCED','RECONCILE','SUPPRESSED')) problems,(select updated_at from operations where key='worker') heartbeat,(select published from documents where path='/') release,(select updated_at from operations where key='backup') backup",
    )
  ).rows[0];
  const hidden = (id = "") => (
    <>
      <input type="hidden" name="area" value={area} />
      <input type="hidden" name="id" value={id} />
    </>
  );
  const grant = cms ? (
    <label>
      Approved role
      <select name="role" defaultValue="editor">
        {roles
          .filter((r) => r !== "administrator" || p.seat)
          .map((r) => (
            <option key={r}>{r}</option>
          ))}
      </select>
    </label>
  ) : (
    <div className="duo">
      <label>
        Mailbox or administration
        <select name="box">
          {boxes.map((x) => (
            <option key={x.id} value={x.id}>
              {x.address}
            </option>
          ))}
          <option value="mail_admin">Administration only</option>
        </select>
      </label>
      <label>
        Effective access
        <select name="level">
          <option value="read">Read</option>
          <option value="manage">Read and manage</option>
          <option value="send">Read, manage and Send As</option>
        </select>
      </label>
    </div>
  );
  const act = (name: string) => (
    <button key={name} name="action" value={name}>
      {name}
    </button>
  );
  return (
    <>
      <h1>{cms ? "Access requests" : "Mail administration"}</h1>
      <p>
        All three owners can manage both workspaces and send as every mailbox.
        Other employees need a separate grant for each workspace.
      </p>
      {q.updated && (
        <p className="success" role="status">
          Change recorded. Check the new state below.
        </p>
      )}
      {q.error && cms && <p className="alert">{q.error}</p>}
      {!p.session.fresh && (
        <p className="alert">
          Sign out and sign in again before changing permissions.
        </p>
      )}
      <div className="panel">
        <h2>
          Superadmin seats ·{" "}
          {seats.filter((s) => s.name && !s.suspended).length} of 3 active
        </h2>
        {seats.map((s) => (
          <div key={s.position} className="record">
            <b>
              SA-{s.position} · {s.name || "Awaiting enrollment"}
            </b>{" "}
            {s.suspended ? "Suspended" : s.name ? "Active" : "Vacant"}
            {p.seat && cms && s.name && s.seat !== p.seat && (
              <details>
                <summary>Recovery</summary>
                <form action={accessAction}>
                  {hidden(s.seat)}
                  {s.suspended && !s.candidate && (
                    <label>
                      Verified candidate email
                      <input type="email" required name="email" />
                    </label>
                  )}
                  <label>
                    <input type="checkbox" name="confirm" required />{" "}
                    {s.suspended
                      ? s.candidate
                        ? "Confirm replacement with " + s.candidate
                        : "Stage a candidate without owner access"
                      : "Suspend both workspaces and revoke sessions immediately"}
                  </label>
                  {act(
                    s.suspended
                      ? s.candidate
                        ? "Confirm replacement"
                        : "Propose"
                      : "Suspend",
                  )}
                </form>
              </details>
            )}
          </div>
        ))}
      </div>
      {(p.seat || cms) && (
        <details className="panel">
          <summary>Invite an employee</summary>
          <form action={accessAction}>
            {hidden()}
            <div className="duo">
              <label>
                Full name
                <input required name="name" />
              </label>
              <label>
                Verified onboarding email
                <input type="email" name="email" required />
              </label>
            </div>
            <label>
              Department
              <input name="department" required />
            </label>
            {grant}
            <p>
              Only the named workspace is granted. The invitation expires after
              seven days.
            </p>
            {act("Invite")}
          </form>
        </details>
      )}
      <div className="panel">
        <h2>Registration queue</h2>
        {requests.length === 0 && <p>No current requests.</p>}
        {requests.map((x) => (
          <details className="record" key={x.id}>
            <summary>
              {x.name} · {x.department} ·{" "}
              {x.expires < new Date() && x.state !== "Active"
                ? "Expired"
                : x.state}
            </summary>
            <p>
              {x.email} · Requested {x.responsibility} {x.proposed} · Approved{" "}
              {x.approved || "—"}
            </p>
            {x.expires > new Date() && (
              <form action={accessAction}>
                {hidden(x.id)}
                {x.state === "Pending" && (
                  <>
                    {grant}
                    {(cms || p.seat) && act("Approve")}
                    {act("Decline")}
                  </>
                )}
                {x.state === "Invited" && !x.seat && act("Resend")}
                {x.state === "Provisioning" && act("Mark failed")}
                {x.state === "Failed" && act("Retry")}
                {[
                  "Pending",
                  "Invited",
                  "Provisioning",
                  "Failed",
                  "Verify",
                ].includes(x.state) &&
                  !x.seat &&
                  act("Cancel")}
              </form>
            )}
          </details>
        ))}
      </div>
      {!cms && (
        <>
          <section className="panel">
            <h2>Company mailboxes</h2>
            <p>
              {localMail()
                ? "Local simulation only. No external delivery or provider grants."
                : "Provider rights must be reconciled daily."}
            </p>
            <div className="scrolltable">
              <table>
                <thead>
                  <tr>
                    <th>Address</th>
                    {seats.map((s) => (
                      <th key={s.position}>SA-{s.position}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {boxes.map((b) => (
                    <tr key={b.id}>
                      <th>
                        {b.address}
                        <br />
                        <small>{b.state}</small>
                      </th>
                      {seats.map((s) => {
                        const g = rights.find(
                          (r) => r.box === b.id && r.seat === s.seat,
                        );
                        return (
                          <td key={s.position}>
                            {g &&
                            g.verified_at &&
                            !s.suspended &&
                            (localMail() ||
                              new Date().getTime() - g.verified_at.getTime() <
                                86400000) ? (
                              <>
                                {g.manage ? "Read/manage" : "Read"}
                                <br />
                                {g.send_as ? "Send As" : "No send"}
                              </>
                            ) : (
                              "Pending"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {p.seat && (
              <>
                <details>
                  <summary>Register a company mailbox</summary>
                  <form action={accessAction}>
                    {hidden()}
                    <label>
                      Mailbox name
                      <input name="name" required />
                    </label>
                    <label>
                      Address before @vsghindia.com
                      <input name="box" required />
                    </label>
                    <label>
                      Approved signature
                      <input name="signature" required />
                    </label>
                    {act("Register mailbox")}
                  </form>
                </details>
                {boxes.map((x) => (
                  <details key={x.id}>
                    <summary>{x.name} signature</summary>
                    <form action={accessAction}>
                      {hidden(x.id)}
                      <label>
                        Approved signatory
                        <input
                          name="signature"
                          defaultValue={x.signature}
                          required
                        />
                      </label>
                      {act("Update signature")}
                    </form>
                  </details>
                ))}
              </>
            )}
          </section>
          <section className="panel">
            <h2>Delegates</h2>
            {rights
              .filter((r) => !r.seat)
              .map((r) => (
                <form
                  action={accessAction}
                  key={r.box + r.principal}
                  className="record"
                >
                  {hidden(r.principal)}
                  <input type="hidden" name="box" value={r.box} />
                  <b>
                    {r.name} · {r.box}
                  </b>{" "}
                  · {r.send_as ? "Send As" : r.manage ? "Manage" : "Read"} ·{" "}
                  {r.last_login ? nowIndia(r.last_login) : "No sign-in yet"}{" "}
                  {p.seat && (
                    <>
                      <label>
                        <input type="checkbox" name="confirm" required /> End
                        access and active sessions
                      </label>
                      {act("Revoke")}
                    </>
                  )}
                </form>
              ))}
          </section>
          <section className="panel">
            <h2>Service senders</h2>
            {Object.entries(automated).map(([id, email]) => {
              const sender = senders.find((x) => x.id === id);
              return (
                <form action={accessAction} className="record" key={id}>
                  {hidden(id)}
                  <strong>{email}</strong>
                  <p>
                    {sender?.active ? "Enabled" : "Awaiting verification"} ·{" "}
                    {id === "notifications"
                      ? "Internal alerts, invitations and assignments"
                      : "Customer confirmations with department Reply-To"}
                  </p>
                  {p.seat && (
                    <>
                      <label>
                        Template footer
                        <input
                          name="footer"
                          required
                          defaultValue={sender?.footer}
                        />
                      </label>
                      {act("Update footer")}
                      {act("Test sender")}
                    </>
                  )}
                </form>
              );
            })}
          </section>
          <section className="panel">
            <h2>Operational readiness</h2>
            <p>
              Homepage · revision {status.release || "unreleased"} · Pending{" "}
              {status.pending} · Delivery issues {status.problems}
            </p>
            <p>
              Oldest pending ·{" "}
              {status.oldest ? nowIndia(status.oldest) + " IST" : "None"} · Last
              mailbox sync ·{" "}
              {status.synced
                ? nowIndia(status.synced) + " IST"
                : "No sync recorded"}
            </p>
            <p>
              Last worker heartbeat ·{" "}
              {status.heartbeat
                ? nowIndia(status.heartbeat) + " IST"
                : "Unavailable"}
            </p>
            <p>
              Backup ·{" "}
              {status.backup ? nowIndia(status.backup) : "No recent evidence"} ·
              Identity · {localMail() ? "Simulated MFA" : "OIDC"} · DNS ·{" "}
              {localMail()
                ? "Unverified"
                : senders.length === 2 && senders.every((x) => x.active)
                  ? "Operator verified"
                  : "Pending"}
            </p>
            {p.seat && (
              <Link prefetch={false} href="/admin/notifications">
                Review delivery queue
              </Link>
            )}
          </section>
          <section className="panel">
            {p.seat && (
              <>
                <h2>Unconfirmed submissions</h2>
                <p>
                  Check Sent and the provider trace before clearing a hold. This
                  action never resends the message.
                </p>
                {(
                  await db.query(
                    "select a.id,a.box,a.created_at,p.name from mail_actions a join principals p on p.id=a.principal where a.outcome='Checking' order by a.created_at",
                  )
                ).rows.map((r) => (
                  <form className="record" action={accessAction} key={r.id}>
                    {hidden(r.id)}
                    <b>
                      {r.name} · {r.box} · {nowIndia(r.created_at)} IST
                    </b>
                    <p>Reference {r.id}</p>
                    <label>
                      Trace reference
                      <input required name="reference" minLength={6} />
                    </label>
                    <label>
                      Provider outcome
                      <select name="outcome">
                        <option>Submitted</option>
                        <option>Not submitted</option>
                      </select>
                    </label>
                    <label>
                      <input type="checkbox" name="confirm" required /> I
                      checked the provider record
                    </label>
                    {act("Record outcome")}
                  </form>
                ))}
              </>
            )}
            <h2>Recent mail activity</h2>
            {(
              await db.query(
                "select action,created_at,actor from audit_events where action like 'mail %' order by id desc limit 12",
              )
            ).rows.map((r, i) => (
              <p key={i}>
                {nowIndia(r.created_at)} · {r.action} · {r.actor.slice(0, 8)}
              </p>
            ))}
          </section>
        </>
      )}
    </>
  );
}
