import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { authSettings, identity, staff } from "@/cms/access";
import { actions, permitted } from "@/cms/editorial";
import { categories, readiness } from "@/cms/model";
import { database, audit, transaction } from "@/db/connect";
import { Editor, AdminForm } from "@/components/admin/forms";
import { preview, exitPreview } from "@/cms/preview";
import { NetworkPage } from "@/components/networking/network-page";
import { publishedEntries } from "@/cms/reader";
import { AboutScrollFlow } from "@/components/about/about-scroll-flow";
import { aboutPageList } from "@/content/about";
import {
  resolveAboutPage,
  resolveCapabilityPage,
  resolveCareerVacancies,
  resolveInsightArticles,
} from "@/content/resolve";
import { careersPage } from "@/content/careers";
import { normalizeInsightArticle } from "@/content/insight-articles";
import { InsightArticleView } from "@/components/domain/insight-article-view";
import { GlobalPartnerDirectory } from "@/components/domain/global-partner-directory";
import { AboutPageView } from "@/components/about/about-page-view";
import { CapabilityPageView } from "@/components/domain/capability-page-view";
import { BusinessPageView } from "@/components/domain/business-page-view";
import { BusinessLinePageView } from "@/components/domain/business-line-page-view";
import { ContactPageView } from "@/components/domain/contact-page-view";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "VSGH content administration",
  robots: { index: false, follow: false },
};
const sections: Record<string, string> = {
  dashboard: "Dashboard",
  content: "Website",
  homepage: "Homepage",
  services: "Networking",
  divisions: "Business divisions",
  industries: "Industries",
  projects: "Projects",
  partners: "Partners",
  insights: "Insights",
  careers: "Careers",
  media: "Media",
  navigation: "Navigation",
  seo: "SEO",
  publishing: "Publishing",
  enquiries: "Enquiries",
  audit: "Audit",
  users: "Staff access",
  settings: "Site settings",
};
const kinds: Record<string, string> = {
  homepage: "homepage",
  services: "service",
  divisions: "corporate",
  industries: "industry",
  projects: "project",
  partners: "partner",
  insights: "article",
  careers: "vacancy",
  settings: "settings",
  navigation: "navigation",
};
export default async function Admin({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const segments = (await params).section ?? [],
    section = segments[0] ?? "dashboard",
    q = await searchParams;
  if (segments.length > 1) notFound();
  if (section === "login")
    return (
      <main id="main" className="cms-login">
        <p>VSGH India Pvt Ltd</p>
        <h1>Staff sign-in</h1>
        {authSettings() ? (
          <Link prefetch={false} href="/api/auth/signin?callbackUrl=%2Fadmin">
            Continue with company sign-in
          </Link>
        ) : (
          <p>Company sign-in is unavailable. Contact the site administrator.</p>
        )}
      </main>
    );
  const actor = await staff();
  if (!actor) redirect("/admin/login");
  const editorial = !["operator", "auditor"].includes(actor.role);
  const allowed = (s: string) =>
    s === "dashboard" ||
    (s === "users" && actor.role === "administrator") ||
    (s === "enquiries" && ["administrator", "operator"].includes(actor.role)) ||
    (s === "audit" && ["administrator", "auditor"].includes(actor.role)) ||
    (editorial && !["users", "enquiries", "audit"].includes(s));
  if (
    !allowed(section) ||
    !(section in sections || section === "preview" || section === "edit")
  )
    notFound();
  const db = database();
  let body;
  if (section === "preview") {
    const user = await identity();
    if (!user || !q.id || !/^[a-f\d-]{36}$/.test(q.id)) notFound();
    const {
      rows: [r],
    } = await db.query(
      "SELECT d.path,d.kind,r.payload FROM previews p JOIN documents d ON d.id=p.document_id JOIN revisions r ON r.document_id=d.id AND r.version=p.version WHERE p.id=$1 AND p.session_id=$2 AND p.expires>now()",
      [q.id, user.session],
    );
    if (!r) notFound();
    const previewUrl = "/admin/preview?id=" + encodeURIComponent(q.id);
    const panel =
      q.frame === "1" ? null : (
        <div className="cms-preview-bar">
          <span>Private revision preview</span>
          <nav aria-label="Preview width">
            {["full", "tablet", "mobile"].map((size) => (
              <Link
                key={size}
                href={previewUrl + "&size=" + size}
                aria-current={(q.size ?? "full") === size ? "page" : undefined}
              >
                {size === "full"
                  ? "Full width"
                  : size === "tablet"
                    ? "Tablet"
                    : "Mobile"}
              </Link>
            ))}
          </nav>
          <form action={exitPreview}>
            <input type="hidden" name="id" value={q.id} />
            <button>Exit preview</button>
          </form>
        </div>
      );
    if (q.frame !== "1" && (q.size === "tablet" || q.size === "mobile"))
      return (
        <main id="main">
          {panel}
          <iframe
            className="cms-device-preview"
            title={q.size + " private page preview"}
            width={q.size === "tablet" ? 768 : 390}
            src={previewUrl + "&frame=1"}
          />
        </main>
      );
    const article =
      r.kind === "article"
        ? normalizeInsightArticle(r.payload, "preview")
        : null;
    const view = categories.includes(r.kind) ? (
      <NetworkPage
        entry={{ path: r.path, kind: r.kind, content: r.payload }}
        entries={await publishedEntries()}
      />
    ) : article ? (
      <InsightArticleView article={article} preview />
    ) : r.kind === "partner" ? (
      <main id="main">
        <h1>Global programme partners</h1>
        <GlobalPartnerDirectory partners={[r.payload]} />
      </main>
    ) : r.kind === "vacancy" ? (
      <CapabilityPageView
        page={await resolveCapabilityPage(careersPage)}
        vacancies={[r.payload]}
      />
    ) : r.path === "/careers" ? (
      <CapabilityPageView
        page={r.payload}
        vacancies={await resolveCareerVacancies()}
      />
    ) : r.path === "/insights" ? (
      <CapabilityPageView
        page={r.payload}
        articles={await resolveInsightArticles()}
      />
    ) : r.path === "/about/company" ? (
      <AboutScrollFlow
        pages={await Promise.all(
          aboutPageList.map((page) =>
            page.path === r.path ? r.payload : resolveAboutPage(page),
          ),
        )}
      />
    ) : r.path.startsWith("/about/") ? (
      <AboutPageView page={r.payload} />
    ) : r.path === "/contact" ? (
      <ContactPageView page={r.payload} />
    ) : r.path === "/business" ? (
      <BusinessPageView page={r.payload} />
    ) : r.path.startsWith("/business/") ? (
      <BusinessLinePageView line={r.payload} />
    ) : r.kind === "corporate" ? (
      <CapabilityPageView page={r.payload} />
    ) : null;
    if (!view) notFound();
    return (
      <>
        {panel}
        {view}
      </>
    );
  } else if (section === "edit") {
    const {
      rows: [doc],
    } = await db.query(
      "SELECT d.*,r.payload FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version=d.draft WHERE d.path=$1 OR d.id=(SELECT document_id FROM route_aliases WHERE path=$1)",
      [q.path ?? ""],
    );
    if (!doc) notFound();
    const history = await db.query(
      "SELECT r.version,r.actor,r.created_at,ARRAY(SELECT key FROM jsonb_object_keys(r.payload) AS key WHERE r.payload->key IS DISTINCT FROM previous.payload->key) changed FROM revisions r LEFT JOIN revisions previous ON previous.document_id=r.document_id AND previous.version=r.version-1 WHERE r.document_id=$1 ORDER BY r.version DESC",
      [doc.id],
    );
    const reviews = await db.query(
      "SELECT role,approved,note,version FROM reviews WHERE document_id=$1 ORDER BY version DESC,role",
      [doc.id],
    );
    const releases = await db.query(
      "SELECT version,action,created_at FROM releases WHERE document_id=$1 ORDER BY created_at DESC",
      [doc.id],
    );
    const media = await db.query(
        "SELECT id FROM media WHERE status='APPROVED'",
      ),
      services = await db.query(
        "SELECT path FROM documents WHERE kind='service'",
      );
    body = (
      <>
        <h1>{doc.payload.title ?? doc.payload.headline ?? doc.path}</h1>
        <p>
          {doc.path} · {doc.state} · Draft {doc.draft} · Published{" "}
          {doc.published ?? "none"}
        </p>
        {(categories.includes(doc.kind) ||
          ["corporate", "partner", "article", "vacancy"].includes(
            doc.kind,
          )) && (
          <form action={preview}>
            <input type="hidden" name="path" value={doc.path} />
            <button>Preview this revision</button>
          </form>
        )}
        {doc.payload.seoTitle && (
          <details>
            <summary>Search preview</summary>
            <p>{doc.payload.seoTitle}</p>
            <p>vsghindia.com{doc.payload.canonicalPath ?? doc.path}</p>
            <p>{doc.payload.description}</p>
          </details>
        )}
        <Editor
          key={doc.id + ":" + doc.draft + ":" + doc.state}
          path={doc.path}
          version={doc.draft}
          initial={
            categories.includes(doc.kind)
              ? {
                  ...doc.payload,
                  ...(["service", "industry", "project"].includes(doc.kind)
                    ? { canonicalPath: doc.payload.canonicalPath ?? doc.path }
                    : {}),
                  blocks: doc.payload.blocks ?? [],
                }
              : doc.payload
          }
          allowed={actions.filter((a) => permitted(actor, a))}
          choices={{
            src: ["", ...media.rows.map((m) => "/media/" + m.id)],
            readiness: [...readiness],
            cta: ["network-site-survey", "network-rfq", "technical-support"],
            image: [
              "",
              "/images/network-hero.webp",
              ...media.rows.map((m) => "/media/" + m.id),
            ],
            sections: [
              "services",
              "industries",
              "process",
              "explorer",
              "portfolio",
              "projects",
              "insights",
            ],
            featured: services.rows.map((x) => x.path),
          }}
        />
        <h2>Review decisions</h2>
        {reviews.rows.length ? (
          reviews.rows.map((r) => (
            <p key={r.version + ":" + r.role}>
              Revision {r.version} · {r.role} ·{" "}
              {r.approved ? "Approved" : "Changes requested"}
              {r.note ? " · " + r.note : ""}
            </p>
          ))
        ) : (
          <p>No reviews recorded.</p>
        )}
        <h2>Revision history</h2>
        {history.rows.map((r) => (
          <p key={r.version}>
            Revision {r.version} · {r.created_at.toISOString()} ·{" "}
            {r.changed.join(", ")}
          </p>
        ))}
        <h2>Releases</h2>
        {releases.rows.map((r, i) => (
          <p key={i}>
            {r.action} · revision {r.version ?? "withdrawn"} ·{" "}
            {r.created_at.toISOString()}
          </p>
        ))}
      </>
    );
  } else if (section === "dashboard") {
    const changes = editorial
      ? (
          await db.query(
            "SELECT path,state,updated_at FROM documents ORDER BY updated_at DESC,path LIMIT 6",
          )
        ).rows
      : [];
    const alerts = editorial
      ? (
          await db.query(
            "SELECT path,state FROM documents WHERE state IN ('CHANGES_REQUESTED','IN_REVIEW','APPROVED') ORDER BY updated_at ASC LIMIT 10",
          )
        ).rows
      : [];
    const inbox = allowed("enquiries")
      ? (
          await db.query(
            "SELECT category,status,created_at FROM enquiries ORDER BY created_at DESC LIMIT 5",
          )
        ).rows
      : [];
    const counts = editorial
      ? (
          await db.query(
            "SELECT state,count(*) FROM documents GROUP BY state ORDER BY state",
          )
        ).rows
      : [];
    body = (
      <>
        <h1>Website administration</h1>
        <p>Signed in as {actor.role}.</p>
        {counts.map((r) => (
          <p key={r.state}>
            {r.state} · {r.count}
          </p>
        ))}
        {editorial && (
          <>
            <h2>Review and publishing</h2>
            {alerts.length ? (
              alerts.map((r) => (
                <p key={r.path}>
                  <Link href={"/admin/edit?path=" + encodeURIComponent(r.path)}>
                    {r.path}
                  </Link>{" "}
                  · {r.state}
                </p>
              ))
            ) : (
              <p>No revisions awaiting a decision.</p>
            )}
            <h2>Recently updated</h2>
            {changes.map((r) => (
              <p key={r.path}>
                <Link href={"/admin/edit?path=" + encodeURIComponent(r.path)}>
                  {r.path}
                </Link>{" "}
                · {r.state} · {r.updated_at.toISOString().slice(0, 10)}
              </p>
            ))}
          </>
        )}
        {allowed("enquiries") && (
          <>
            <h2>Recent enquiries</h2>
            {inbox.map((e, i) => (
              <p key={i}>
                {e.category} · {e.status} ·{" "}
                {e.created_at.toISOString().slice(0, 10)}
              </p>
            ))}
          </>
        )}
        {allowed("enquiries") && (
          <Link href="/admin/enquiries">
            {
              (
                await db.query(
                  "SELECT count(*) FROM enquiries WHERE status='NEW'",
                )
              ).rows[0].count
            }{" "}
            new enquiries
          </Link>
        )}
      </>
    );
  } else if (section === "audit") {
    const events = await db.query(
      "SELECT * FROM audit_events ORDER BY id DESC LIMIT 100",
    );
    body = (
      <>
        <h1>Audit history</h1>
        {events.rows.map((r) => (
          <p key={r.id}>
            {r.created_at.toISOString()} · {r.action} · {r.entity}
          </p>
        ))}
        {!events.rowCount && <p>No recorded events.</p>}
      </>
    );
  } else if (section === "users") {
    const users = await db.query(
      "SELECT subject,role,active FROM staff WHERE issuer=$1 ORDER BY subject",
      [process.env.OIDC_ISSUER],
    );
    body = (
      <>
        <h1>Staff access</h1>
        {users.rows.map((u) => (
          <p key={u.subject}>
            {u.subject} · {u.role} · {u.active ? "Active" : "Revoked"}
          </p>
        ))}
        <AdminForm>
          <input type="hidden" name="action" value="staff" />
          <label>
            Approved identity provider subject
            <input name="subject" required />
          </label>
          <label>
            Role
            <select name="role">
              {[
                "editor",
                "technical",
                "business",
                "publisher",
                "operator",
                "auditor",
                "administrator",
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="active" defaultChecked /> Active
          </label>
        </AdminForm>
      </>
    );
  } else if (section === "media") {
    const records = await db.query(
      "SELECT id,name,status,rights,alt FROM media WHERE (name ILIKE $1 OR alt ILIKE $1) AND ($2='' OR status=$2) ORDER BY created_at DESC LIMIT 100",
      ["%" + (q.find ?? "").slice(0, 100) + "%", q.state ?? ""],
    );
    body = (
      <>
        <h1>Media library</h1>
        <form>
          <label>
            Find image
            <input name="find" defaultValue={q.find} />
          </label>
          <label>
            Status
            <select name="state" defaultValue={q.state ?? ""}>
              <option value="">All</option>
              <option>QUARANTINED</option>
              <option>APPROVED</option>
              <option>ARCHIVED</option>
            </select>
          </label>
          <button>Filter</button>
        </form>
        {permitted(actor, "save") && (
          <AdminForm>
            <input type="hidden" name="action" value="upload" />
            <label>
              Image (850 KB maximum)
              <input
                type="file"
                name="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                required
              />
            </label>
            <label>
              Rights and source
              <input name="rights" required />
            </label>
            <label>
              Alternative text
              <input name="alt" required />
            </label>
          </AdminForm>
        )}
        {records.rows.map((m) => (
          <article key={m.id}>
            <h2>{m.name}</h2>
            <p>
              {m.status} · {m.alt} · {m.rights}
            </p>
            {m.status === "QUARANTINED" && permitted(actor, "save") && (
              <details>
                <summary>Edit media details</summary>
                <AdminForm>
                  <input type="hidden" name="action" value="media-details" />
                  <input type="hidden" name="id" value={m.id} />
                  <label>
                    Display filename
                    <input
                      name="name"
                      defaultValue={m.name}
                      required
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Usage rights
                    <input
                      name="rights"
                      defaultValue={m.rights}
                      required
                      maxLength={500}
                    />
                  </label>
                  <label>
                    Image description
                    <input
                      name="alt"
                      defaultValue={m.alt}
                      required
                      maxLength={180}
                    />
                  </label>
                </AdminForm>
              </details>
            )}
            {m.status === "QUARANTINED" && (
              <Link href={"/admin/media-preview/" + m.id}>
                Review image derivative
              </Link>
            )}
            {m.status === "APPROVED" && (
              <Link href={"/media/" + m.id}>View approved image</Link>
            )}
            {permitted(actor, "publish") && (
              <AdminForm>
                <input type="hidden" name="id" value={m.id} />
                <label>
                  Media action
                  <select name="action">
                    <option value="approve-media">Approve derivative</option>
                    <option value="archive-media">Archive asset</option>
                  </select>
                </label>
              </AdminForm>
            )}
          </article>
        ))}
        {!records.rowCount && <p>No media uploaded.</p>}
      </>
    );
  } else if (section === "enquiries") {
    const records = await transaction(async (c) => {
      await audit(c, actor.id, "enquiries-read", "queue");
      return c.query(
        "SELECT e.*,e.follow_up::text AS follow_up,o.state delivery  ,(SELECT coalesce(jsonb_agg(jsonb_build_object('action',action,'note',note,'time',ev.created_at) ORDER BY ev.created_at),'[]') FROM enquiry_events ev WHERE ev.enquiry_id=e.id) history FROM enquiries e JOIN outbox o ON o.enquiry_id=e.id WHERE ($1='' OR e.status=$1) ORDER BY e.created_at DESC LIMIT 50",
        [q.status ?? ""],
      );
    });
    body = (
      <>
        <h1>Enquiries</h1>
        <form method="post" action="/admin/export">
          <button>Export private enquiries</button>
        </form>
        <form>
          <label>
            Status filter
            <input name="status" defaultValue={q.status} />
          </label>
          <button>Filter</button>
        </form>
        {records.rows.map((r) => (
          <article key={r.id}>
            <h2>{r.details.organization}</h2>
            <p>
              {r.id} · {r.category} · {r.status} · Notification {r.delivery}
            </p>
            <p>
              {r.details.name} · {r.details.email}
            </p>
            <p>{r.details.message}</p>
            {r.details.project && (
              <dl>
                {Object.entries(r.details.project)
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{String(v)}</dd>
                    </div>
                  ))}
              </dl>
            )}
            <details>
              <summary>Enquiry history</summary>
              {r.history.map(
                (
                  e: { time: string; action: string; note: string },
                  i: number,
                ) => (
                  <p key={i}>
                    {e.time} · {e.action} {e.note}
                  </p>
                ),
              )}
            </details>
            {actor.role === "administrator" && r.status === "CLOSED" && (
              <AdminForm>
                <input type="hidden" name="action" value="erase" />
                <input type="hidden" name="id" value={r.id} />
                <label>
                  Erase this closed enquiry and its history. Enter the reference
                  to confirm.
                  <input name="confirmation" required />
                </label>
              </AdminForm>
            )}
            <AdminForm>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="action" value="lead" />
              <label>
                Status
                <select name="status" defaultValue={r.status}>
                  {[
                    "NEW",
                    "ASSIGNED",
                    "CONTACTED",
                    "QUALIFIED",
                    "QUOTED",
                    "WON",
                    "LOST",
                    "CLOSED",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Assigned staff
                <input name="assigned" defaultValue={r.assigned ?? ""} />
              </label>
              <label>
                Follow-up
                <input
                  type="date"
                  name="follow_up"
                  defaultValue={r.follow_up ?? ""}
                />
              </label>
              <label>
                Internal note
                <textarea name="note" />
              </label>
            </AdminForm>
            {r.delivery === "FAILED" && (
              <AdminForm>
                <input type="hidden" name="action" value="retry" />
                <input type="hidden" name="id" value={r.id} />
                Retry notification
              </AdminForm>
            )}
          </article>
        ))}
        {!records.rowCount && <p>No matching enquiries.</p>}
      </>
    );
  } else {
    const kind = kinds[section] ?? "",
      term = (q.find ?? "").slice(0, 100),
      offset = Math.max(0, Math.min(Number(q.page) || 0, 10000)) * 25;
    const order =
      q.sort === "title"
        ? "title ASC NULLS LAST,d.path"
        : q.sort === "oldest"
          ? "d.updated_at ASC,d.path"
          : "d.updated_at DESC,d.path";
    const result = await db.query(
      "SELECT d.path,d.kind,d.state,d.updated_at,r.payload->>'owner' owner,r.payload->>'title' title FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version=d.draft WHERE ($1='' OR d.kind=$1) AND d.path ILIKE $2 AND ($3='' OR d.state=$3) ORDER BY " +
        order +
        " LIMIT 26 OFFSET $4",
      [kind, "%" + term + "%", q.state ?? "", offset],
    );
    body = (
      <>
        <h1>{sections[section]}</h1>
        <form>
          <label>
            Find a page
            <input name="find" defaultValue={term} />
          </label>
          <label>
            Lifecycle
            <select name="state" defaultValue={q.state ?? ""}>
              <option value="">All states</option>
              {[
                "DRAFT",
                "IN_REVIEW",
                "APPROVED",
                "PUBLISHED",
                "UNPUBLISHED",
                "ARCHIVED",
                "CHANGES_REQUESTED",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select name="sort" defaultValue={q.sort ?? "recent"}>
              <option value="recent">Recently updated</option>
              <option value="oldest">Oldest update</option>
              <option value="title">Title</option>
            </select>
          </label>
          <button>Filter</button>
        </form>
        <ul>
          {result.rows.slice(0, 25).map((r) => (
            <li key={r.path}>
              <Link href={"/admin/edit?path=" + encodeURIComponent(r.path)}>
                {r.title || r.path}
              </Link>{" "}
              · {r.state} · {r.updated_at.toISOString().slice(0, 10)}
              {r.owner && " · " + r.owner}
            </li>
          ))}
        </ul>
        {!result.rowCount && <p>No matching records.</p>}
        {result.rows.length > 25 && (
          <Link
            href={
              "?" +
              new URLSearchParams({
                sort: q.sort ?? "recent",
                find: term,
                state: q.state ?? "",
                page: String(offset / 25 + 1),
              })
            }
          >
            Next page
          </Link>
        )}
        {section === "content" && permitted(actor, "save") && (
          <details>
            <summary>Create page</summary>
            <AdminForm>
              <input type="hidden" name="action" value="create" />
              <p>
                For a service, enter its scope, expected deliverables and
                exclusions. Use one item per line.
              </p>
              <label>
                Service scope
                <textarea name="scope" />
              </label>
              <label>
                Service deliverables
                <textarea name="deliverables" />
              </label>
              <label>
                Service exclusions
                <textarea name="exclusions" />
              </label>
              <label>
                Type
                <select name="kind">
                  {[
                    "service",
                    "industry",
                    "project",
                    "article",
                    "vacancy",
                    "partner",
                    "redirect",
                    "landing",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Canonical path or collection key
                <input name="path" required />
              </label>
              <p>
                Partners use partner/slug. Public notices use /privacy or
                /terms. Articles use /insights/slug. Vacancies use vacancy/slug.
                For a redirect, enter redirect/ followed by the old path, then
                the destination in Title.
              </p>
              <label>
                Title or redirect destination
                <input name="title" required />
              </label>
              <label>
                Summary
                <textarea name="summary" required />
              </label>
            </AdminForm>
          </details>
        )}
      </>
    );
  }
  return (
    <main id="main" className="cms-shell">
      <nav aria-label="CMS navigation">
        {Object.entries(sections)
          .filter(([s]) => allowed(s))
          .map(([s, label]) => (
            <Link
              key={s}
              href={"/admin/" + s}
              aria-current={s === section ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        <Link prefetch={false} href="/api/auth/signout">
          Sign out
        </Link>
      </nav>
      <div>{body}</div>
    </main>
  );
}
