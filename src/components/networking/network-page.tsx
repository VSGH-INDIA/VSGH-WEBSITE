import Image from "next/image";
import Link from "next/link";
import { publicMenu } from "@/cms/navigation";
import { resolveInsightArticles } from "@/content/resolve";
import type { Entry } from "@/cms/model";
import { processSteps } from "@/content/network";
import { ServiceData } from "./service-data";
import { HomeJsonLd } from "@/components/home/home-json-ld";
const survey = "/contact?enquiry=network-site-survey";
const portfolio: [string, string][] = [
  ["Aerospace & defence", "/business/aerospace-systems-components"],
  ["Advanced materials & research", "/materials/overview"],
  ["Industrial trade", "/business/imports-exports"],
  ["Global programmes", "/business/global-programmes"],
];
function Cards({ entries }: { entries: Entry[] }) {
  return (
    <div className="net-cards">
      {entries.map((e) => (
        <Link key={e.path} href={e.path}>
          {e.content.image && (
            <Image
              src={e.content.image}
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
function Process() {
  return (
    <section className="net-band">
      <h2>From first survey to handover</h2>
      <ol className="net-process">
        {processSteps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}
const nodes = [
  [
    "Provider handoff",
    "The carrier circuit enters the site at an agreed handoff.",
    "lan-wan",
  ],
  [
    "Firewall",
    "Traffic passes between defined network zones according to an agreed policy.",
    "network-security",
  ],
  [
    "Core & distribution",
    "Shared switching connects floors and buildings to central resources.",
    "lan-wan",
  ],
  [
    "Access switch",
    "Local switches connect work areas, access points and shared equipment.",
    "structured-cabling",
  ],
  [
    "Wired LAN",
    "Labelled outlets connect fixed devices back to the communications room.",
    "structured-cabling",
  ],
  [
    "Wireless access point",
    "An access point extends the wired network to mobile devices.",
    "enterprise-wireless",
  ],
  [
    "Servers",
    "Rack-mounted systems host local applications and shared resources.",
    "it-infrastructure",
  ],
];
function Explorer({ entries }: { entries: Entry[] }) {
  return (
    <section className="net-band">
      <h2>Explore an example network</h2>
      <p>Select a connection to see its role.</p>
      <div className="net-explorer">
        {nodes.map(([name, text, slug]) => (
          <details key={name}>
            <summary>{name}</summary>
            <p>{text}</p>
            {entries.some((e) => e.path === "/it-solutions/" + slug) && (
              <Link href={"/it-solutions/" + slug}>Explore the service →</Link>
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
  const canContact = !legal && paths.includes("/contact");
  const articles =
    home && c.sections.includes("insights")
      ? await resolveInsightArticles()
      : [];
  const byKind = (kind: string) => entries.filter((e) => e.kind === kind);
  const services = byKind("service"),
    industries = byKind("industry"),
    projects = byKind("project");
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
          <Image
            src={c.image}
            alt={c.alt}
            fill
            sizes="100vw"
            priority
            unoptimized={c.image.startsWith("/media/")}
          />
        )}
        <div className="net-hero-inner">
          <p className="net-kicker">
            {home ? (
              c.title.toLowerCase().includes("enterprise networking") &&
              c.title.toLowerCase().includes("it infrastructure") ? (
                "VSGH Network & Infrastructure Solutions"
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
              <Link href={"/contact?enquiry=" + c.cta}>
                {c.cta === "network-site-survey"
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
                  has("/it-solutions/network-services")
                    ? "/it-solutions/network-services"
                    : "#network-solutions"
                }
              >
                Explore Network Solutions ↓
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
                <h2>Networking & IT solutions</h2>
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
              <h2>Infrastructure by industry</h2>
              <Cards entries={industries} />
            </section>
          );
        if (section === "process") return <Process key={section} />;
        if (section === "explorer")
          return <Explorer key={section} entries={entries} />;
        if (section === "portfolio")
          return (
            <section className="net-band" key={section}>
              <h2>Engineering across divisions</h2>
              <p>
                VSGH India Pvt Ltd connects industrial manufacturers, research
                interests and international business programmes.
              </p>
              <div className="net-links">
                {(has("/it-solutions")
                  ? [
                      ["Enterprise IT infrastructure", "/it-solutions"] as [
                        string,
                        string,
                      ],
                      ...portfolio,
                    ]
                  : portfolio
                )
                  .filter(([, path]) => paths.includes(path))
                  .map(([label, path]) => (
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
              <h2>Projects</h2>
              <Cards entries={projects} />
            </section>
          );
        if (section === "insights")
          return (
            <section className="net-band" key={section}>
              <h2>Research and engineering insights</h2>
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
          <h2>Discuss your network project</h2>
          <div className="net-links">
            <Link href={survey}>Request a site survey ↗</Link>
            <Link href="/contact?enquiry=network-rfq">Request a quote ↗</Link>
            <Link href="/contact">Corporate enquiries ↗</Link>
          </div>
        </section>
      )}
    </main>
  );
}
