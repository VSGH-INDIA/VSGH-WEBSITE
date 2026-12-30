import { database } from "../../src/db/connect";
import { launchEntries } from "../../src/content/launch";
import { IMPLEMENTED_ROUTES } from "../../src/lib/navigation";
import { validateEntry, categories } from "../../src/cms/model";
import { normalizeGlobalProgrammePartner } from "../../src/content/global-programme-partners";
import { configuration } from "../../src/lib/activation";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
async function check() {
  const cfg = configuration();
  assert(
    ["staging", "production", "local"].includes(cfg.mode),
    "Select database-backed environment without snapshot setting",
  );
  const db = database();
  const publicRows = (
    await db.query(
      "select d.id,d.path,d.published,d.kind,r.actor,r.payload,r.hash from documents d join revisions r on r.document_id=d.id and r.version=d.published",
    )
  ).rows;
  const aliases = new Map(
    (await db.query("select path,canonical from published_paths")).rows.map(
      (r) => [r.path, r.canonical],
    ),
  );
  const media = new Set(
    (
      await db.query(
        "select id from media where status='APPROVED' and length(derivative)>0 and length(original)>0",
      )
    ).rows.map((r) => "/media/" + r.id),
  );
  const required = new Set([
    ...IMPLEMENTED_ROUTES,
    ...launchEntries.map((e) => e.path),
  ]);
  if (!cfg.local) {
    required.add("/privacy");
    required.add("/terms");
    assert(
      cfg.identity && cfg.mail && cfg.challenge,
      "Readiness configuration incomplete",
    );
  }
  for (const path of required)
    assert(aliases.has(path), "Missing release " + path);
  assert(
    publicRows.some(
      (r) => r.kind === "partner" && normalizeGlobalProgrammePartner(r.payload),
    ),
    "Missing approved partner",
  );
  const routes = [];
  for (const d of publicRows) {
    assert(
      cfg.local ||
        (d.actor !== "local-fixture" &&
          (!categories.includes(d.kind) ||
            (
              await db.query(
                "select 1 from reviews where document_id=$1 and version=$2 and approved and actor<>$3 group by document_id having count(distinct role)=2 and count(distinct actor)=2",
                [d.id, d.published, d.actor],
              )
            ).rowCount === 1)),
      "Unapproved release " + d.path,
    );
    const c = d.payload;
    if (categories.includes(d.kind)) {
      validateEntry({ path: d.path, kind: d.kind, content: c });
      assert(
        c.listed &&
          !["PLANNED", "UNAVAILABLE"].includes(c.readiness) &&
          (!c.expiresOn ||
            c.expiresOn >= new Date().toISOString().slice(0, 10)),
        d.path,
      );
    }
    const images = Array.from(
      new Set(JSON.stringify(c).match(/\/media\/[a-f0-9-]{36}/g) ?? []),
    );
    for (const src of images)
      assert(media.has(src), "Missing asset for " + d.path);
    const links: string[] = [
      ...(c.featured ?? []),
      ...(c.industryPaths ?? []),
      ...(c.home?.connections ?? []).map(
        (x: { servicePath: string }) => x.servicePath,
      ),
      ...(c.home?.divisions ?? []).map((x: { href: string }) => x.href),
      ...(c.home?.projectPaths ?? []),
      ...(c.home?.articlePaths ?? []),
    ];
    if (c.home) links.push(c.home.secondaryPath);
    if (d.kind === "navigation")
      links.push(...[...c.primary, ...c.footer].map((x) => x.href));
    for (const block of c.blocks ?? [])
      if (block.type === "links")
        links.push(
          ...block.links.map((x: { href: string }) => x.href.split(/[?#]/)[0]),
        );
    for (const dest of links)
      assert(aliases.has(dest), "Broken dependency " + d.path + " → " + dest);
    if (d.path.startsWith("/"))
      routes.push({
        path: d.path,
        status: 200,
        canonical: "https://vsghindia.com" + d.path,
        revision: d.published,
        hash: d.hash,
        images: [
          ...images,
          ...(c.image?.startsWith?.("/images/") ? [c.image] : []),
        ],
        links,
      });
  }
  for (const { source, destination } of (
    await db.query(
      "select source,destination from redirects union all select path,canonical from published_paths where path<>canonical",
    )
  ).rows) {
    assert(
      aliases.get(destination) === destination,
      "Redirect chain or missing release",
    );
    routes.push({
      path: source,
      status: 308,
      canonical: "https://vsghindia.com" + destination,
    });
  }
  assert(
    !(
      await db.query(
        "select 1 from publication_checks where refreshed_at is null",
      )
    ).rowCount,
    "Retry pending refresh",
  );
  const unresolved = await db.query(
    "select 1 from enquiries where assigned is not null and employee is null and status<>'CLOSED'",
  );
  assert(!unresolved.rowCount, "Resolve historic assignments");
  if (process.argv[2])
    await writeFile(process.argv[2], JSON.stringify(routes, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
  console.log("Verified", routes.length, "routes and redirects in", cfg.mode);
}
check().finally(() => database().end());
