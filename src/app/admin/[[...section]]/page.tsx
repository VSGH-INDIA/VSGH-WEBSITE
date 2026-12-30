import { Shell, type Item } from "@/workspaces/shell";
import { Overview } from "@/workspaces/overview";
import { enabled } from "@/workspaces/registry";
import { workspace } from "@/workspaces/permissions";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { authSettings, identity, staff } from "@/cms/access";
import { actions, permitted } from "@/cms/editorial";
import { categories, readiness } from "@/cms/model";
import Image from "next/image";
import { footerCopy } from "@/cms/navigation";
import { homeControls } from "@/content/home-controls";
import { Workspace, operations } from "@/components/admin/operations";
import { configuration } from "@/lib/activation";
import { database } from "@/db/connect";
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
  services: "Services",
  divisions: "Business divisions",
  industries: "Industries",
  projects: "Case studies",
  customers: "Customers",
  work: "Projects",
  support: "Support",
  notifications: "Notifications",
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
  const demo = configuration().local && process.env.VSGH_OWNER_DEMO === "1";
  if (section === "login")
    return (
      <main id="main" className={enabled() ? "v22 entrance" : "cms-login"}>
        <section className={enabled() ? "panel" : "staff-card"}>
          <strong>
            VSGH INDIA &nbsp; / &nbsp; {demo ? "LOCAL DEMO" : "STAFF"}
          </strong>
          <h1>Staff sign-in</h1>
          {enabled() && <h2>VSGH CMS</h2>}
          {demo ? (
            <p>
              On the next screen choose <b>VSGH single sign-on</b>, then{" "}
              <b>Leela Rao · Owner</b>. This Mac simulates MFA and captures
              messages locally. Use fictional details only.
            </p>
          ) : (
            <p>
              Use your named company account and complete multi-factor
              authentication. If your session expired, sign in again. For
              recovery or an access denial, ask a second administrator to check
              your invitation and role.
            </p>
          )}
          {authSettings() ? (
            <Link
              prefetch={false}
              className={enabled() ? "primary" : "staff-start"}
              href={
                "/api/auth/signin?callbackUrl=" +
                encodeURIComponent(
                  q.lead && /^[a-f0-9-]{36}$/.test(q.lead)
                    ? "/admin/enquiries?id=" + q.lead
                    : q.ticket && /^[a-f0-9-]{36}$/.test(q.ticket)
                      ? "/admin/support?id=" + q.ticket
                      : "/admin",
                )
              }
            >
              Continue with company sign-in
            </Link>
          ) : (
            <p>
              Company sign-in is unavailable. Contact the site administrator.
            </p>
          )}
          {enabled() && (
            <>
              <Link prefetch={false} href="/admin/signup">
                Request CMS access or activate invitation
              </Link>
              <Link prefetch={false} href="/mail/login">
                Looking for company mail?
              </Link>
            </>
          )}
          {demo && (
            <p className="demo-tools">
              <a href="/demo" target="_blank" rel="noopener">
                12-step guide
              </a>
              <Link prefetch={false} href="/demo/inbox">
                Local inbox
              </Link>
              <Link prefetch={false} href="/portal">
                Customer portal
              </Link>
              <Link href="/">Public site</Link>
            </p>
          )}
        </section>
      </main>
    );
  const actor = await staff();
  if (!actor)
    redirect(
      "/admin/login" +
        (q.id &&
        /^[a-f0-9-]{36}$/.test(q.id) &&
        ["support", "enquiries"].includes(section)
          ? "?" + (section === "support" ? "ticket" : "lead") + "=" + q.id
          : ""),
    );
  const person = await workspace();
  const editorial = !["operator", "auditor"].includes(actor.role);
  const allowed = (s: string) =>
    s === "dashboard" ||
    (operations.includes(s)
      ? actor.role === "administrator" ||
        (actor.role === "operator" &&
          ["enquiries", "work", "support"].includes(s))
      : s === "audit"
        ? ["administrator", "auditor"].includes(actor.role)
        : editorial);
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
      "SELECT r.version,r.actor,r.created_at,r.payload,coalesce((select name from users where id::text=r.actor),r.actor) editor,ARRAY(SELECT key FROM jsonb_object_keys(r.payload) AS key WHERE r.payload->key IS DISTINCT FROM previous.payload->key) changed FROM revisions r LEFT JOIN revisions previous ON previous.document_id=r.document_id AND previous.version=r.version-1 WHERE r.document_id=$1 ORDER BY r.version DESC",
      [doc.id],
    );
    const reviews = await db.query(
      "SELECT actor,role,approved,note,version FROM reviews WHERE document_id=$1 ORDER BY version DESC,role",
      [doc.id],
    );
    const releases = await db.query(
      "SELECT l.id,l.version,l.action,l.created_at,p.refreshed_at,p.release_id FROM releases l left join publication_checks p on p.release_id=l.id WHERE l.document_id=$1 ORDER BY l.created_at DESC",
      [doc.id],
    );
    const media = await db.query(
        "SELECT id,name,alt FROM media WHERE status='APPROVED'",
      ),
      services = await db.query(
        "SELECT d.path,d.kind,coalesce(r.payload->>'title',d.path) title FROM documents d join revisions r on d.id=r.document_id and d.published=r.version where d.path like '/%' order by title",
      );
    const pages = (kind: string) =>
      services.rows.filter((r) => r.kind === kind).map((r) => r.path);
    const reviewers = await db.query(
      "select role,display_name from staff where active and issuer=$1 and role in ('technical','business') order by role",
      [process.env.OIDC_ISSUER],
    );
    const nextDecision =
      doc.state === "IN_REVIEW"
        ? "Awaiting " +
          ["technical", "business"]
            .filter(
              (role) =>
                !reviews.rows.some(
                  (r) =>
                    r.role === role && r.version === doc.draft && r.approved,
                ),
            )
            .join(" and ") +
          " approval"
        : doc.state === "APPROVED"
          ? "An administrator or publisher can now release this version."
          : doc.state === "PUBLISHED"
            ? "Check the public page in a signed-out window."
            : doc.state === "DRAFT" &&
                !reviews.rows.some((r) => r.version === doc.draft)
              ? "Preview, then submit for independent review."
              : "Save a new draft before requesting review.";
    const live = history.rows.find((r) => r.version === doc.published);
    body = (
      <>
        <h1>{doc.payload.title ?? doc.payload.headline ?? doc.path}</h1>
        <p>
          {doc.path} · {doc.state} · Draft {doc.draft} · Published{" "}
          {doc.published ?? "none"}
        </p>
        <p>{nextDecision}</p>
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
        <p>
          Last edit · {history.rows[0]?.editor} ·{" "}
          {history.rows[0]?.created_at.toISOString()}
        </p>
        <p>
          Reviewers ·{" "}
          {reviewers.rows
            .map((r) => r.role + " – " + (r.display_name ?? "Awaiting sign-in"))
            .join(" · ") || "Invite a technical and business reviewer"}
        </p>
        {doc.kind === "service" && permitted(actor, "save") && (
          <details>
            <summary>Duplicate as draft</summary>
            <AdminForm label="Duplicate service">
              <input name="action" type="hidden" value="duplicate" />
              <input name="id" type="hidden" value={doc.id} />
              <label>
                New slug
                <input required name="slug" pattern="[a-z0-9-]+" />
              </label>
            </AdminForm>
          </details>
        )}
        {live && (
          <details>
            <summary>Compare live and draft</summary>
            {Object.keys(doc.payload)
              .filter(
                (k) =>
                  JSON.stringify(doc.payload[k]) !==
                  JSON.stringify(live.payload[k]),
              )
              .map((k) => (
                <p key={k}>
                  <strong>{k}</strong> ·{" "}
                  {typeof doc.payload[k] === "object"
                    ? "Changed list or section"
                    : String(live.payload[k] ?? "empty") +
                      " → " +
                      String(doc.payload[k])}
                </p>
              ))}
            {doc.path.startsWith("/") && (
              <Link href={doc.path}>Check live page</Link>
            )}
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
                  focusX: doc.payload.focusX ?? 72,
                  focusY: doc.payload.focusY ?? 50,
                  ...(doc.kind === "homepage"
                    ? { home: doc.payload.home ?? homeControls }
                    : {}),
                  ...(["homepage", "service"].includes(doc.kind)
                    ? { industryPaths: doc.payload.industryPaths ?? [] }
                    : {}),
                  ...(doc.kind === "service"
                    ? { expiresOn: doc.payload.expiresOn ?? "" }
                    : {}),
                  ...(["service", "industry", "project"].includes(doc.kind)
                    ? { canonicalPath: doc.payload.canonicalPath ?? doc.path }
                    : {}),
                  blocks: doc.payload.blocks ?? [],
                }
              : doc.kind === "navigation"
                ? { ...footerCopy, ...doc.payload }
                : doc.payload
          }
          allowed={actions.filter((a) => {
            if (!permitted(actor, a)) return false;
            if (a === "submit")
              return (
                doc.state === "DRAFT" &&
                !reviews.rows.some((r) => r.version === doc.draft)
              );
            if (["reject", "technical", "business"].includes(a))
              return (
                doc.state === "IN_REVIEW" &&
                history.rows[0]?.actor !== actor.id &&
                !reviews.rows.some(
                  (r) =>
                    r.version === doc.draft &&
                    (r.actor === actor.id || r.role === a),
                )
              );
            if (a === "publish") return doc.state === "APPROVED";
            if (a === "rollback")
              return releases.rows.some(
                (r) => r.version && r.version !== doc.published,
              );
            if (a === "unpublish" || a === "archive")
              return (
                doc.path !== "/" &&
                doc.path !== "settings/site" &&
                (a === "archive" ? doc.state !== "ARCHIVED" : !!doc.published)
              );
            return true;
          })}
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
            featured: pages("service"),
            servicePath: pages("service"),
            industryPaths: pages("industry"),
            projectPaths: pages("project"),
            articlePaths: pages("article"),
            secondaryPath: services.rows.map((r) => r.path),
            href: services.rows.map((r) => r.path),
            versions: history.rows.map((r) => String(r.version)),
            ...Object.fromEntries(
              history.rows.map((r) => [
                "version:" + r.version,
                [r.created_at.toISOString().slice(0, 10) + " · " + r.editor],
              ]),
            ),
            ...Object.fromEntries(
              services.rows.map((r) => [
                "label:" + r.path,
                [r.title + " · " + r.path],
              ]),
            ),
            ...Object.fromEntries(
              media.rows.map((m) => [
                "label:/media/" + m.id,
                [m.name + " · " + m.alt],
              ]),
            ),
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
        <h2 id="history">Version history</h2>
        {releases.rows.some((r) => r.release_id && !r.refreshed_at) &&
          permitted(actor, "publish") && (
            <AdminForm label="Retry refresh">
              <input type="hidden" name="action" value="refresh" />
              <input type="hidden" name="path" value={doc.path} />
            </AdminForm>
          )}
        {history.rows.map((r) => (
          <article key={r.version}>
            <strong>{r.editor}</strong> · Revision {r.version} ·{" "}
            {r.created_at.toISOString()} · {r.changed.join(", ")} ·{" "}
            {r.payload.title} · {r.payload.summary}
            {r.payload.image && categories.includes(doc.kind) && (
              <Image
                unoptimized
                src={r.payload.image}
                alt={r.payload.alt}
                width={180}
                height={100}
              />
            )}
            {categories.includes(doc.kind) && (
              <form action={preview}>
                <input type="hidden" name="path" value={doc.path} />
                <input name="version" type="hidden" value={r.version} />
                <button>Preview revision {r.version}</button>
              </form>
            )}
          </article>
        ))}
        <h2>Releases</h2>
        {releases.rows.map((r, i) => (
          <p key={i}>
            {r.id} ·{" "}
            {r.release_id && !r.refreshed_at ? "Refresh pending" : "Released"} ·{" "}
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
    const counts = editorial
      ? (
          await db.query(
            "SELECT state,count(*) FROM documents GROUP BY state ORDER BY state",
          )
        ).rows
      : [];
    body = (
      <>
        {!(person && allowed("enquiries")) && (
          <>
            <h1>Website administration</h1>
            <p>
              Signed in as {actor.role} · {configuration().mode}
            </p>
          </>
        )}
        <div className="work-links">
          {editorial && (
            <>
              {permitted(actor, "save") && (
                <>
                  <Link href="/admin/edit?path=%2F">Edit homepage</Link>
                  <Link href="/admin/services?create=1#new-service">
                    Add service
                  </Link>
                  <Link href="/admin/media">Upload media</Link>
                </>
              )}
              <Link href="/admin/content?state=IN_REVIEW">Review changes</Link>
              <Link href="/admin/edit?path=%2F#history">Version history</Link>
            </>
          )}
          {allowed("enquiries") && (
            <>
              <Link href="/admin/enquiries">Open enquiries</Link>
              <Link href="/admin/work">Projects</Link>
              <Link href="/admin/support">Support</Link>
            </>
          )}
        </div>
        {editorial && (
          <div className="cms-counts">
            {counts.map((r) => (
              <Link href={"/admin/content?state=" + r.state} key={r.state}>
                {r.state.replaceAll("_", " ").toLowerCase()} · {r.count}
              </Link>
            ))}
          </div>
        )}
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
        {allowed("enquiries") && <Workspace page="dashboard" a={actor} q={q} />}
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
  } else if (section === "media") {
    const records = await db.query(
      "SELECT id,name,status,rights,alt,width,height,array(select distinct d.path from documents d join revisions r on r.document_id=d.id where position('/media/'||media.id in r.payload::text)>0) uses FROM media WHERE (name ILIKE $1 OR alt ILIKE $1) AND ($2='' OR status=$2) ORDER BY created_at DESC LIMIT 100",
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
        <div className="media-grid">
          {records.rows.map((m) => (
            <article key={m.id}>
              <h2>{m.name}</h2>
              {m.status !== "ARCHIVED" && (
                <Image
                  unoptimized
                  src={"/admin/media-preview/" + m.id}
                  alt={m.alt}
                  width={180}
                  height={100}
                />
              )}
              <p>
                {m.width} × {m.height} · Uses including history ·{" "}
                {m.uses.join(", ") || "None"}
              </p>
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
        </div>
      </>
    );
  } else if (operations.includes(section)) {
    body = <Workspace page={section} a={actor} q={q} />;
  } else {
    const kind = section === "divisions" ? "" : (kinds[section] ?? ""),
      term = (q.find ?? "").slice(0, 100),
      offset =
        Math.max(0, Math.min(Math.floor(Number(q.page) || 0), 10000)) * 25;
    const scope =
      section === "seo"
        ? " AND d.path LIKE '/%' "
        : section === "publishing" && !q.state
          ? " AND d.state IN ('DRAFT','IN_REVIEW','CHANGES_REQUESTED','APPROVED') "
          : section === "divisions"
            ? " AND (d.path='/business' OR d.path LIKE '/business/%' OR d.kind='division') "
            : "";
    const order =
      q.sort === "title"
        ? "title ASC NULLS LAST,d.path"
        : q.sort === "oldest"
          ? "d.updated_at ASC,d.path"
          : "d.updated_at DESC,d.path";
    const result = await db.query(
      "SELECT d.path,d.kind,d.state,d.updated_at,r.payload->>'owner' owner,r.payload->>'title' title, r.payload->>'seoTitle' seo_title, r.payload->>'description' description FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version=d.draft WHERE ($1='' OR d.kind=$1) AND concat_ws(' ',d.path,r.payload->>'title',r.payload->>'headline') ILIKE $2 AND ($3='' OR d.state=$3)" +
        scope +
        " ORDER BY " +
        order +
        " LIMIT 26 OFFSET $4",
      [kind, "%" + term + "%", q.state ?? "", offset],
    );
    body = (
      <>
        <h1>{sections[section]}</h1>
        {section === "seo" && (
          <p>
            Open a page to review its search title and description. Pages
            without an override use their default metadata.
          </p>
        )}
        {section === "publishing" && (
          <p>
            Drafts and review decisions appear here. Choose a specific lifecycle
            to see released or archived pages.
          </p>
        )}
        {section === "services" && permitted(actor, "save") && (
          <details id="new-service" open={q.create === "1"}>
            <summary>New service</summary>
            <AdminForm label="Create service draft">
              <input type="hidden" name="action" value="create" />
              <input type="hidden" name="kind" value="service" />
              <p>
                Enquiry only. Use lower-case words separated by hyphens for the
                slug. Each line becomes one item.
              </p>
              {[
                "title",
                "slug",
                "summary",
                "scope",
                "deliverables",
                "exclusions",
              ].map((k) => (
                <label key={k}>
                  {k[0]!.toUpperCase() + k.slice(1)}
                  <textarea name={k} required />
                </label>
              ))}
            </AdminForm>
          </details>
        )}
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
              {section === "seo" && (
                <p>
                  {r.seo_title || "Default title"} ·{" "}
                  {r.description || "Default description"}
                </p>
              )}
            </li>
          ))}
        </ul>
        {!result.rowCount && <p>No matching records.</p>}
        {offset > 0 && (
          <Link
            href={
              "?" +
              new URLSearchParams({
                sort: q.sort ?? "recent",
                find: term,
                state: q.state ?? "",
                page: String(offset / 25 - 1),
              })
            }
          >
            Previous page
          </Link>
        )}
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
  if (person) {
    const groups: Record<string, string> = {
      dashboard: "Overview",
      customers: "Business",
      work: "Business",
      support: "Business",
      enquiries: "Business",
      notifications: "Settings",
      audit: "Settings",
      users: "People",
      settings: "Settings",
    };
    const items: Item[] = [];
    for (const group of [
      "Overview",
      "Website",
      "Business",
      "People",
      "Settings",
    ]) {
      for (const [key, label] of Object.entries(sections))
        if (allowed(key) && (groups[key] || "Website") === group)
          items.push([label, "/admin/" + key, group]);
      if (group === "People" && actor.role === "administrator")
        items.push(["Access requests", "/admin/access-requests", group]);
    }
    items.push(["Account and sessions", "/employee", "Settings"]);
    if (demo) {
      items.push(["Owner guide", "/demo", "Help"]);
      if (person.seat) items.push(["Local inbox", "/demo/inbox", "Help"]);
    }
    items.push(["Customer portal", "/portal", "Help"]);
    return (
      <Shell
        name={person.name}
        role={person.seat ? "Superadmin · SA-" + person.seat : actor.role}
        active={sections[section] || "Editor"}
        local={demo}
        tools={actor.role === "administrator"}
        other={!!person.boxes.length || person.admin}
        items={items}
      >
        {section === "dashboard" && allowed("enquiries") && (
          <Overview actor={actor} q={q} />
        )}
        <div
          className={"cms-shell " + (section === "dashboard" ? "lower" : "")}
        >
          <div>{body}</div>
        </div>
      </Shell>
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
      <div>
        <p>
          {section === "dashboard" ? (
            "VSGH India"
          ) : (
            <>
              <Link href="/admin">Dashboard</Link> /{" "}
              {sections[section] ?? "Editor"}
            </>
          )}
          {" · "}
          {demo ? "Local demo" : configuration().mode}
        </p>
        {demo && (
          <div className="demo-tools">
            <Link prefetch={false} href="/demo">
              12-step guide
            </Link>
            {actor.role === "administrator" && (
              <Link prefetch={false} href="/demo/inbox">
                Local inbox
              </Link>
            )}
            <Link href="/">Public site</Link>
            <Link prefetch={false} href="/portal">
              Customer portal
            </Link>
          </div>
        )}
        {body}
      </div>
    </main>
  );
}
