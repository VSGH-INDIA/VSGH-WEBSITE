import { configuration } from "@/lib/activation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { identity, authSettings } from "@/cms/access";
import { memberships, portfolio } from "@/cms/portal";
import { PortalForm } from "./form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Customer portal",
  robots: { index: false, follow: false },
};
export default async function Portal({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}) {
  if (!configuration().portal) notFound();
  const user = await identity();
  if (!user)
    return (
      <main id="main" className="cms-login">
        <h1>Customer portal</h1>
        <Link prefetch={false} href="/api/auth/signin?callbackUrl=%2Fportal">
          Sign in to your account
        </Link>
      </main>
    );
  const principal = { ...user, issuer: authSettings()!.issuer },
    accounts = await memberships(principal);
  const tenant = (await searchParams).tenant ?? accounts[0]?.id;
  if (!accounts.length)
    return (
      <main id="main" className="cms-login">
        <section className="staff-card">
          <h1>Customer portal</h1>
          <p>
            This account has no active customer membership. Sign out and use a
            customer account to open a project or ticket.
          </p>
          <Link
            href="/api/auth/signout?callbackUrl=%2Fportal"
            prefetch={false}
            className="staff-start"
          >
            Sign out
          </Link>{" "}
          <Link href="/admin">Return to staff dashboard</Link>
        </section>
      </main>
    );
  if (!accounts.some((a) => a.id === tenant)) notFound();
  const p = await portfolio(principal, tenant);
  return (
    <main id="main" className="cms-shell">
      <nav aria-label="Customer accounts">
        {accounts.map((a) => (
          <Link key={a.id} href={"/portal?tenant=" + a.id}>
            {a.name}
          </Link>
        ))}
        <Link prefetch={false} href="/api/auth/signout">
          Sign out
        </Link>
      </nav>
      <div>
        <h1>{accounts.find((a) => a.id === tenant)?.name}</h1>
        <h2>Support tickets</h2>
        <PortalForm tenant={tenant} action="ticket" label="Open ticket">
          <label>
            Subject
            <input name="title" required />
          </label>
          <label>
            Category
            <select name="category">
              {["Support", "Maintenance", "Project"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Description
            <textarea name="body" required />
          </label>
        </PortalForm>
        {p.tickets.map((t) => (
          <article key={t.id}>
            <h3>
              {t.title} · {t.status}
            </h3>
            <p>
              {t.id} · {t.priority} · {t.category} ·{" "}
              {t.assigned || "Unassigned"}
            </p>
            {p.messages
              .filter((m) => m.ticket_id === t.id)
              .map((m, i) => (
                <p key={i}>
                  {m.created_at.toISOString()} · {m.body}
                </p>
              ))}
            {t.status !== "CLOSED" && (
              <PortalForm tenant={tenant} action="message" label="Send message">
                <input name="ticket" type="hidden" value={t.id} />
                <label>
                  Reply
                  <textarea name="body" required />
                </label>
              </PortalForm>
            )}
            {p.manager && t.customer_managed && (
              <PortalForm tenant={tenant} action="status" label="Update ticket">
                <input type="hidden" name="ticket" value={t.id} />
                <label>
                  Status
                  <select name="status" defaultValue={t.status}>
                    {[
                      "OPEN",
                      "IN_PROGRESS",
                      "WAITING",
                      "RESOLVED",
                      "CLOSED",
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Assigned staff
                  <input name="assigned" defaultValue={t.assigned ?? ""} />
                </label>
              </PortalForm>
            )}
          </article>
        ))}
        <h2>Project handover</h2>
        {!p.projects.length && <p>No projects recorded.</p>}
        {p.projects.map((r) => (
          <article key={r.id}>
            <h3>{r.title}</h3>
            <p>{r.summary}</p>
            <p>
              {r.stage} · {r.starts} – {r.ends} · {r.milestones.join(" · ")} ·{" "}
              {r.next_step} {r.completion}
            </p>
            {p.manager && r.customer_managed && (
              <PortalForm
                tenant={tenant}
                action="handover"
                label="Save handover document"
              >
                <input type="hidden" name="project" value={r.id} />
                <label>
                  Handover note (UTF-8 text, up to 250 KB)
                  <input
                    type="file"
                    name="file"
                    accept=".txt,text/plain"
                    required
                  />
                </label>
              </PortalForm>
            )}
            {r.document_name && (
              <Link
                download
                prefetch={false}
                href={"/portal/documents/" + r.id}
              >
                {r.document_name}
              </Link>
            )}
          </article>
        ))}
        {p.manager && (
          <PortalForm tenant={tenant} action="project" label="Add project">
            <label>
              Title
              <input name="title" required />
            </label>
            <label>
              Summary
              <textarea name="summary" required />
            </label>
          </PortalForm>
        )}
        <h2>Maintenance agreements</h2>
        {!p.agreements.length && <p>No agreements recorded.</p>}
        {p.agreements.map((a) => (
          <article key={a.id}>
            <h3>{a.tier}</h3>
            <p>
              {a.starts} to {a.ends} · Renewal {a.renewal}{" "}
              {a.due && "· Due within 30 days"}
            </p>
            {a.visits.map((v: string, i: number) => (
              <p key={i}>{v}</p>
            ))}
            {p.manager && (
              <PortalForm tenant={tenant} action="visit" label="Record visit">
                <input type="hidden" name="agreement" value={a.id} />
                <label>
                  Visit record
                  <textarea name="note" required />
                </label>
              </PortalForm>
            )}
          </article>
        ))}
        {p.manager && (
          <>
            <PortalForm
              tenant={tenant}
              action="agreement"
              label="Add agreement"
            >
              <label>
                Service tier
                <input name="tier" required />
              </label>
              {["starts", "ends", "renewal"].map((n) => (
                <label key={n}>
                  {n}
                  <input type="date" name={n} required />
                </label>
              ))}
            </PortalForm>
            <PortalForm
              tenant={tenant}
              action="invite"
              label="Authorize verified email for 72 hours"
            >
              <label>
                Customer name
                <input name="display" required />
              </label>
              <label>
                Verified email
                <input type="email" name="email" required />
              </label>
            </PortalForm>
          </>
        )}
      </div>
    </main>
  );
}
