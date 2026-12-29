import { createHash } from "node:crypto";
import type { Actor } from "./access";
import { audit, transaction } from "../db/connect";
import { partnerSchema, validatePartner } from "./partner";
import { collectionSchemas, type CollectionKind } from "./collections";
import { menuSchema } from "./navigation";
import { validateFields, type Fields } from "./structured";
import { categories, validateEntry, type Content, type Entry } from "./model";
export const actions = [
  "save",
  "submit",
  "technical",
  "business",
  "reject",
  "publish",
  "unpublish",
  "rollback",
  "archive",
  "restore",
] as const;
type Action = (typeof actions)[number];
const grants: Record<Action, string[]> = {
  restore: ["editor", "administrator"],
  save: ["editor", "administrator"],
  submit: ["editor", "administrator"],
  technical: ["technical"],
  business: ["business"],
  reject: ["technical", "business"],
  publish: ["publisher", "administrator"],
  unpublish: ["publisher", "administrator"],
  rollback: ["publisher", "administrator"],
  archive: ["publisher", "administrator"],
};
export const permitted = (actor: Actor, action: Action) =>
  Boolean(actor.seat) || grants[action].includes(actor.role);
export async function edit(
  actor: Actor,
  path: string,
  expected: number,
  action: Action,
  input?: Content,
  target?: number,
  note = "",
) {
  if (!permitted(actor, action)) throw Error("Access denied");
  return transaction(async (c) => {
    const {
      rows: [doc],
    } = await c.query("SELECT * FROM documents WHERE path=$1 FOR UPDATE", [
      path,
    ]);
    if (!doc || doc.draft !== expected)
      throw Error("Revision changed. Reload before saving.");
    const version =
      action === "rollback" || action === "restore" ? target : expected;
    const {
      rows: [revision],
    } = await c.query(
      "SELECT * FROM revisions WHERE document_id=$1 AND version=$2",
      [doc.id, version],
    );
    if (!revision) throw Error("Revision unavailable");
    let state = doc.state,
      draft = doc.draft,
      published = doc.published;
    if (action === "save" || action === "restore") {
      if (action === "restore") input = revision.payload;
      if (!input) throw Error("Missing content");
      if (categories.includes(doc.kind))
        validateEntry({ path, kind: doc.kind, content: input });
      else if (doc.kind === "partner") {
        const p = partnerSchema.parse(input);
        if (p.slug !== revision.payload.slug || p.id !== revision.payload.id)
          throw Error("Controlled identifier changed");
      } else if (doc.kind in collectionSchemas) {
        const payload =
          collectionSchemas[doc.kind as CollectionKind].parse(input);
        if ("slug" in payload && payload.slug !== revision.payload.slug)
          throw Error("Controlled identifier changed");
      } else if (doc.kind === "navigation") menuSchema.parse(input);
      else validateFields(input, revision.payload as Fields);
      draft++;
      state = "DRAFT";
      await c.query(
        "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,$2,$3,$4,$5)",
        [
          doc.id,
          draft,
          input,
          createHash("sha256").update(JSON.stringify(input)).digest("hex"),
          actor.id,
        ],
      );
    } else if (action === "submit") {
      if (state !== "DRAFT") throw Error("Save a new draft before review");
      state = "IN_REVIEW";
    } else if (
      action === "technical" ||
      action === "business" ||
      action === "reject"
    ) {
      if (state !== "IN_REVIEW" || revision.actor === actor.id)
        throw Error("An independent review is required");
      const previous = await c.query(
        "SELECT actor,role,approved FROM reviews WHERE document_id=$1 AND version=$2",
        [doc.id, version],
      );
      const reviewRole =
        action === "reject"
          ? previous.rows[0]?.role === "technical"
            ? "business"
            : "technical"
          : action;
      if (
        previous.rows.some(
          (r) => r.actor === actor.id || r.role === reviewRole || !r.approved,
        )
      )
        throw Error("Two independent reviewers are required");
      await c.query(
        "INSERT INTO reviews(document_id,version,role,actor,approved,note,reviewer_staff) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          doc.id,
          version,
          reviewRole,
          actor.id,
          action !== "reject",
          note.slice(0, 1200),
          actor.employee ?? null,
        ],
      );
      state =
        action === "reject"
          ? "CHANGES_REQUESTED"
          : previous.rowCount === 1
            ? "APPROVED"
            : "IN_REVIEW";
    } else {
      if (action === "publish" || action === "rollback") {
        const decisions = await c.query(
          "select r.role,r.actor,r.approved,r.reviewer_staff,s.active,s.role current_role,s.issuer,exists(select 1 from principals p join owner_seats o on o.principal=p.id where p.enabled and not o.suspended and p.issuer=s.issuer and p.subject=s.subject) as owner from reviews r left join staff s on s.id=r.reviewer_staff where document_id=$1 and version=$2",
          [doc.id, version],
        );
        if (action === "publish" || decisions.rowCount) {
          if (
            new Set(decisions.rows.map((r) => r.actor)).size !== 2 ||
            !["technical", "business"].every((role) =>
              decisions.rows.some(
                (r) =>
                  r.approved &&
                  r.role === role &&
                  r.actor !== revision.actor &&
                  (!actor.employee ||
                    (r.active &&
                      (r.current_role === role || r.owner) &&
                      r.issuer === process.env.OIDC_ISSUER)),
              ),
            )
          )
            throw Error(
              "Both reviews must come from active independent technical and business reviewers.",
            );
        }
        if (action === "publish" && state !== "APPROVED")
          throw Error("Both reviews required");
        if (
          action === "rollback" &&
          !(
            await c.query(
              "SELECT 1 FROM releases WHERE document_id=$1 AND version=$2 AND action IN ('publish','rollback')",
              [doc.id, version],
            )
          ).rowCount
        )
          throw Error("Select a previously released revision");
        if (doc.kind === "partner") {
          const partner = validatePartner(revision.payload);
          if (
            !(
              await c.query(
                "SELECT 1 FROM media WHERE id=$1 AND status='APPROVED' FOR SHARE",
                [partner.logo.src.slice(7)],
              )
            ).rowCount
          )
            throw Error("Image requires approval");
        }
        if (doc.kind === "redirect") {
          const redirect = collectionSchemas.redirect.parse(revision.payload);
          await c.query(
            "SELECT pg_advisory_xact_lock(hashtextextended($1,64011))",
            [redirect.source],
          );
          if (
            (
              await c.query("SELECT 1 FROM route_aliases WHERE path=$1", [
                redirect.source,
              ])
            ).rowCount
          )
            throw Error("Path is reserved");
          if (
            !(
              await c.query(
                "SELECT 1 FROM documents WHERE path=$1 AND published IS NOT NULL FOR SHARE",
                [redirect.destination],
              )
            ).rowCount ||
            (
              await c.query("SELECT 1 FROM documents WHERE path=$1", [
                redirect.source,
              ])
            ).rowCount ||
            "redirect/" + redirect.source !== doc.path
          )
            throw Error("Invalid redirect");
          await c.query(
            "INSERT INTO redirects(source,destination,actor) VALUES($1,$2,$3) ON CONFLICT(source) DO UPDATE SET destination=excluded.destination,actor=excluded.actor",
            [redirect.source, redirect.destination, actor.id],
          );
        }
        if (doc.kind === "navigation") {
          const menu = menuSchema.parse(revision.payload);
          for (const item of [...menu.primary, ...menu.footer]) {
            if (
              !(
                await c.query(
                  "SELECT 1 FROM documents WHERE path=$1 AND published IS NOT NULL FOR SHARE",
                  [item.href],
                )
              ).rowCount
            )
              throw Error("Release each linked page first");
          }
        }
        await c.query("delete from dependencies where document_id=$1", [
          doc.id,
        ]);
        if (doc.kind === "navigation" || doc.kind === "redirect") {
          const paths =
            doc.kind === "navigation"
              ? [...revision.payload.primary, ...revision.payload.footer].map(
                  (i) => i.href,
                )
              : [revision.payload.destination];
          for (const target of paths)
            await c.query(
              "insert into dependencies(document_id,target) select $1,id from published_paths where path=$2 on conflict do nothing",
              [doc.id, target],
            );
        }
        const content = revision.payload as Content;
        if (categories.includes(doc.kind)) {
          validateEntry({ path, kind: doc.kind as Entry["kind"], content });
          if (
            !content.listed ||
            ["UNAVAILABLE", "PLANNED"].includes(content.readiness)
          )
            throw Error("Content is ineligible for public display");
          for (const block of content.blocks ?? []) {
            if (
              block.type === "image" &&
              !(
                await c.query(
                  "SELECT 1 FROM media WHERE id=$1 AND status='APPROVED' FOR SHARE",
                  [block.image.slice(7)],
                )
              ).rowCount
            )
              throw Error("Image requires approval");
            if (block.type === "links") {
              for (const link of block.links) {
                const destination = link.href.split(/[?#]/)[0];
                if (
                  !(
                    await c.query(
                      "SELECT 1 FROM published_paths WHERE path=$1",
                      [destination],
                    )
                  ).rowCount
                )
                  throw Error("Release each linked page first");
              }
            }
          }
          if (
            content.image.startsWith("/media/") &&
            !(
              await c.query(
                "SELECT 1 FROM media WHERE id=$1 AND status='APPROVED' FOR SHARE",
                [content.image.slice(7)],
              )
            ).rowCount
          )
            throw Error("Image requires approval");
          if (
            content.expiresOn &&
            content.expiresOn < new Date().toISOString().slice(0, 10)
          )
            throw Error(
              "Content is ineligible. Renew and review expired claims.",
            );
          const h = content.home;
          const targets = [
            ...content.featured,
            ...(content.industryPaths ?? []),
            ...(h
              ? [
                  h.secondaryPath,
                  ...h.divisions.map((d) => d.href),
                  ...h.connections.map((d) => d.servicePath),
                  ...h.projectPaths,
                  ...h.articlePaths,
                ]
              : []),
            ...(content.blocks ?? []).flatMap((b) =>
              b.type === "links"
                ? b.links.map((l) => l.href.split(/[?#]/)[0]!)
                : [],
            ),
          ];
          for (const link of new Set(targets)) {
            const target = (
              await c.query(
                "select d.id,d.kind,r.payload from documents d join published_paths p on p.id=d.id join revisions r on r.document_id=d.id and r.version=d.published where p.path=$1 for share of d",
                [link],
              )
            ).rows[0];
            if (
              !target ||
              target.id === doc.id ||
              (target.payload.expiresOn &&
                target.payload.expiresOn <
                  new Date().toISOString().slice(0, 10)) ||
              ((content.featured.includes(link) ||
                h?.connections.some((d) => d.servicePath === link)) &&
                target.kind !== "service")
            )
              throw Error(
                "Release each linked page first or replace the unavailable link: " +
                  link,
              );
            await c.query(
              "insert into dependencies(document_id,target) values($1,$2) on conflict do nothing",
              [doc.id, target.id],
            );
          }
          for (const link of content.featured) {
            if (
              !(
                await c.query("SELECT 1 FROM published_paths WHERE path=$1", [
                  link,
                ])
              ).rowCount
            )
              throw Error("Release each featured service first");
          }
        }
        if (
          categories.includes(doc.kind) &&
          content.canonicalPath &&
          content.canonicalPath !== doc.path
        ) {
          const next = content.canonicalPath;
          await c.query(
            "SELECT pg_advisory_xact_lock(hashtextextended($1,64011))",
            [doc.path],
          );
          await c.query(
            "DELETE FROM route_aliases WHERE path=$1 AND document_id=$2",
            [next, doc.id],
          );
          await c.query("UPDATE documents SET path=$1 WHERE id=$2", [
            next,
            doc.id,
          ]);
          await c.query(
            "INSERT INTO route_aliases(path,document_id) VALUES($1,$2)",
            [doc.path, doc.id],
          );
          await c.query(
            "UPDATE redirects SET destination=$1 WHERE destination=$2",
            [next, doc.path],
          );
          await audit(c, actor.id, "change-canonical", doc.path + " → " + next);
        }
        published = version;
        state =
          action === "rollback" && draft !== version ? "DRAFT" : "PUBLISHED";
      } else {
        if (
          doc.path === "/" ||
          (await c
            .query("select 1 from dependencies where target=$1", [doc.id])
            .then((r) => r.rowCount))
        )
          throw Error(
            "Release each dependent page with updated links before withdrawal. The homepage must stay live.",
          );
        await c.query("delete from dependencies where document_id=$1", [
          doc.id,
        ]);
        if (doc.path === "settings/site")
          throw Error(
            "Site settings must have a released revision. Publish a replacement.",
          );
        if (
          (
            await c.query(
              "select 1 from redirects where destination=$1 union all select 1 from documents d join revisions r on d.id=r.document_id and d.published=r.version where d.kind='navigation' and exists(select 1 from jsonb_array_elements((r.payload->'primary')||(r.payload->'footer')) i where i->>'href'=$1)",
              [doc.path],
            )
          ).rowCount
        )
          throw Error("Release each dependent menu or redirect first.");
        if (doc.kind === "redirect")
          await c.query("DELETE FROM redirects WHERE source=$1", [
            doc.path.slice("redirect/".length),
          ]);
        published = null;
        state = action === "archive" ? "ARCHIVED" : "UNPUBLISHED";
      }
      await c.query(
        "WITH r AS (INSERT INTO releases(document_id,version,previous,actor,action) VALUES($1,$2,$3,$4,$5) RETURNING id) INSERT INTO publication_checks(release_id,path) SELECT r.id,d.path FROM r JOIN documents d ON d.id=$1",
        [doc.id, published, doc.published, actor.id, action],
      );
    }
    await c.query(
      "UPDATE documents SET draft=$1,published=$2,state=$3,updated_at=now() WHERE id=$4",
      [draft, published, state, doc.id],
    );
    await audit(c, actor.id, action, doc.id + ":" + version);
    return { draft, published, state };
  });
}
