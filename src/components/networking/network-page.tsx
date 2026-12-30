import Image from "next/image";
import Link from "next/link";
import { publicMenu } from "@/cms/navigation";
import { resolveInsightArticles } from "@/content/resolve";
import type { Entry } from "@/cms/model";
import { homeControls } from "@/content/home-controls";
import { ServiceData } from "./service-data";
import { HomeJsonLd } from "@/components/home/home-json-ld";
const survey = "/contact?enquiry=network-site-survey";
function Cards({ entries }: { entries: Entry[] }) {
  return (
    <div className="net-cards">
      {entries.map((e) => (
        <Link key={e.path} href={e.path}>
          {e.content.image && (
            <Image
              src={
                e.content.image +
                (e.content.image.startsWith("/media/") ? "?w=480" : "")
              }
              alt={e.content.alt}
              width={480}
              height={270}
              sizes="(max-width:640px) 90vw, 25vw"
              unoptimized={e.content.image.startsWith("/media/")}
            />
          )}
          <h3>
            {e.content.title} <span aria-hidden>↗</span>
          </h3>
          {e.kind === "service" && e.content.readiness === "ENQUIRY_ONLY" && (
            <span className="net-kicker">Enquiry only</span>
          )}
          <p>{e.content.summary}</p>
        </Link>
      ))}
    </div>
  );
}
function Process({ h = homeControls }: { h?: typeof homeControls }) {
  return (
    <section className="net-band">
      <h2>{h.processHeading}</h2>
      <ol className="net-process">
        {h.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}
function Explorer({
  entries,
  h,
}: {
  entries: Entry[];
  h: typeof homeControls;
}) {
  return (
    <section className="net-band">
      <h2>{h.explorerHeading}</h2>
      <p>{h.explorerIntro}</p>
      <div className="net-explorer">
        {h.connections.map(({ label: name, body: text, servicePath }) => (
          <details key={name}>
            <summary>{name}</summary>
            <p>{text}</p>
            {entries.some((e) => e.path === servicePath) && (
              <Link href={servicePath}>Explore the service →</Link>
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
export async function NetworkPage({
  entry,
  entries,
}: {
  entry: Entry;
  entries: Entry[];
}) {
  const c = entry.content,
    home = entry.kind === "homepage",
    division = entry.kind === "division";
  const { paths } = await publicMenu();
  const legal = entry.path === "/privacy" || entry.path === "/terms";
  const context = ["service", "industry"].includes(entry.kind)
    ? "&source=" + encodeURIComponent(entry.path)
    : "";
  const canContact = !legal && paths.includes("/contact");
  const h = c.home ?? homeControls;
  const allArticles =
    home && c.sections.includes("insights")
      ? await resolveInsightArticles()
      : [];
  const byKind = (kind: string) => entries.filter((e) => e.kind === kind);
  const services = byKind("service"),
    articles = allArticles.filter(
      (a) =>
        !h.articlePaths.length ||
        h.articlePaths.includes("/insights/" + a.slug),
    ),
    industries = byKind("industry").filter(
      (i) => !c.industryPaths?.length || c.industryPaths.includes(i.path),
    ),
    projects = byKind("project").filter(
      (p) => !h.projectPaths.length || h.projectPaths.includes(p.path),
    );
  const featured = c.featured.flatMap((path) =>
    entries.filter((e) => e.path === path),
  );
  const sections = home
    ? c.sections
    : division
      ? ["services", "industries", "process", "explorer"]
      : entry.path === "/industries"
        ? ["industries"]
        : entry.path === "/projects"
          ? ["projects"]
          : [];
  const has = (p: string) => entries.some((e) => e.path === p);
  return (
    <main id="main" className="network">
      {entry.kind === "service" && entry.content.readiness === "AVAILABLE" && (
        <ServiceData entry={entry} />
      )}
      <HomeJsonLd
        title={c.seoTitle}
        description={c.description}
        {...{ path: entry.path }}
      />
      <section className={home ? "net-hero" : "net-intro"}>
        {c.image && (
          <picture>
            {c.image.startsWith("/media/") && (
              <source media="(max-width: 768px)" srcSet={c.image + "?w=960"} />
            )}
            <Image
              src={c.image}
              alt={c.alt}
              fill
              style={
                c.focusX === undefined && c.focusY === undefined
                  ? undefined
                  : {
                      objectPosition:
                        (c.focusX ?? 50) + "% " + (c.focusY ?? 50) + "%",
                    }
              }
              sizes="100vw"
              priority
              unoptimized={c.image.startsWith("/media/")}
            />
          </picture>
        )}
        <div className="net-hero-inner">
          <p className="net-kicker">
            {home ? (
              c.title.toLowerCase().includes("enterprise networking") &&
              c.title.toLowerCase().includes("it infrastructure") ? (
                h.intro
              ) : (
                "Enterprise Networking & IT Infrastructure"
              )
            ) : legal ? (
              "VSGH India Pvt Ltd"
            ) : (
              <Link href={has("/it-solutions") ? "/it-solutions" : "/"}>
                VSGH · Engineering & infrastructure
              </Link>
            )}
          </p>
          <h1>{c.title}</h1>
          {entry.kind === "service" && c.readiness === "ENQUIRY_ONLY" && (
            <p className="net-kicker">
              Enquiry only · Availability subject to review
            </p>
          )}
          <p className="net-lede">{c.summary}</p>
          <div className="net-actions">
            {canContact && (
              <Link href={"/contact?enquiry=" + c.cta + context}>
                {home
                  ? h.primaryLabel
                  : c.cta === "network-site-survey"
                    ? "Request a Site Survey"
                    : c.cta === "network-rfq"
                      ? "Request a Quote"
                      : "Discuss technical support"}{" "}
                <span aria-hidden>↗</span>
              </Link>
            )}
            {home && (
              <Link
                href={
                  paths.includes(h.secondaryPath)
                    ? h.secondaryPath
                    : "#network-solutions"
                }
              >
                {h.secondaryLabel} ↓
              </Link>
            )}
          </div>
        </div>
      </section>
      {sections.map((section) => {
        if (section === "services")
          return (
            <section key={section} id="network-solutions" className="net-band">
              <div className="net-section-head">
                <h2>{h.serviceHeading}</h2>
                {has("/it-solutions") && (
                  <Link href="/it-solutions">View all IT solutions →</Link>
                )}
              </div>
              {(home ? featured : services).length ? (
                <Cards entries={home ? featured : services} />
              ) : (
                <p>
                  Discuss your installation requirements, site constraints and
                  project timeline with VSGH.
                </p>
              )}
            </section>
          );
        if (section === "industries" && industries.length)
          return (
            <section key={section} className="net-band">
              <h2>{h.industryHeading}</h2>
              <Cards entries={industries} />
            </section>
          );
        if (section === "process") return <Process h={h} key={section} />;
        if (section === "explorer")
          return <Explorer h={h} key={section} entries={entries} />;
        if (section === "portfolio")
          return (
            <section className="net-band" key={section}>
              <h2>{h.divisionHeading}</h2>
              <p>{h.divisionSummary}</p>
              <div className="net-links">
                {h.divisions
                  .filter((d) => paths.includes(d.href))
                  .map(({ label, href: path }) => (
                    <Link key={path} href={path}>
                      {label} ↗
                    </Link>
                  ))}
              </div>
            </section>
          );
        if (section === "projects" && projects.length)
          return (
            <section key={section} className="net-band">
              <h2>{h.projectHeading}</h2>
              <Cards entries={projects} />
            </section>
          );
        if (section === "insights" && (articles.length || !c.home))
          return (
            <section className="net-band" key={section}>
              <h2>{h.insightsHeading}</h2>
              <div className="net-links">
                {articles.slice(0, 3).map((a) => (
                  <Link key={a.slug} href={"/insights/" + a.slug}>
                    {a.title} →
                  </Link>
                ))}
                {paths.includes("/research/overview") && (
                  <Link href="/research/overview">Explore research →</Link>
                )}
                {paths.includes("/insights") && (
                  <Link href="/insights">Read insights →</Link>
                )}
              </div>
            </section>
          );
        return null;
      })}
      {(
        [
          ["Project scope", c.scope],
          ["Deliverables", c.deliverables],
          ["Scope boundaries", c.exclusions],
        ] as const
      ).map(
        ([heading, items]) =>
          items.length > 0 && (
            <section key={heading} className="net-band">
              <h2>{heading}</h2>
              <ul>
                {items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </section>
          ),
      )}
      {entry.kind === "service" && (
        <>
          <Process />
          <section className="net-band">
            <h2>Planning for your facility</h2>
            <p>
              Describe the number of sites, operating hours, project constraints
              and who manages the existing installation in your enquiry.
            </p>
            <div className="net-links">
              {industries.slice(0, 3).map((i) => (
                <Link key={i.path} href={i.path}>
                  {i.content.title} →
                </Link>
              ))}
            </div>
          </section>
          {services.length > 1 && (
            <section className="net-band">
              <h2>Related network services</h2>
              <Cards
                entries={services
                  .filter((s) => s.path !== entry.path)
                  .slice(0, 3)}
              />
            </section>
          )}
        </>
      )}
      {!home && featured.length > 0 && (
        <section className="net-band">
          <h2>Related services</h2>
          <Cards entries={featured} />
        </section>
      )}
      {(c.blocks ?? []).map((b, i) => (
        <section key={i} className="net-band">
          <h2>{b.title}</h2>
          {b.type === "paragraph" ? (
            <p>{b.body}</p>
          ) : b.type === "list" ? (
            <ul>
              {b.items.map((x, j) => (
                <li key={j}>{x}</li>
              ))}
            </ul>
          ) : b.type === "process" ? (
            <ol className="net-process">
              {b.items.map((x, j) => (
                <li key={j}>{x}</li>
              ))}
            </ol>
          ) : b.type === "statistic" ? (
            <p>{b.value}</p>
          ) : b.type === "image" ? (
            <Image
              src={b.image}
              alt={b.alt}
              unoptimized
              width={800}
              height={480}
            />
          ) : b.type === "table" ? (
            <div className="net-table">
              <table>
                <thead>
                  <tr>
                    {b.columns.map((x, j) => (
                      <th key={j} scope="col">
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, j) => (
                    <tr key={j}>
                      {r.map((x, k) => (
                        <td key={k}>{x}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : b.type === "links" ? (
            <div className="net-links">
              {b.links
                .filter((l) => paths.includes(l.href.split(/[?#]/)[0]!))
                .map((l) => (
                  <Link key={l.href} href={l.href}>
                    {l.label}
                  </Link>
                ))}
            </div>
          ) : b.type === "faq" ? (
            b.questions.map((f) => (
              <details key={f.question}>
                <summary>{f.question}</summary>
                <p>{f.answer}</p>
              </details>
            ))
          ) : (
            <Cards
              entries={
                b.type === "services"
                  ? services
                  : b.type === "industries"
                    ? industries
                    : projects
              }
            />
          )}
        </section>
      ))}
      {c.faq.length > 0 && (
        <section className="net-band">
          <h2>Frequently asked questions</h2>
          {c.faq.map((f) => (
            <details key={f.question}>
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </section>
      )}
      {canContact && (
        <section className="net-band net-consult">
          <h2>{h.consultHeading}</h2>
          <div className="net-links">
            <Link href={survey + context}>{h.surveyLabel} ↗</Link>
            <Link href={"/contact?enquiry=network-rfq" + context}>
              {h.quoteLabel} ↗
            </Link>
            <Link href="/contact">{h.corporateLabel} ↗</Link>
          </div>
        </section>
      )}
    </main>
  );
}
