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
  grants[action].includes(actor.role);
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
        "SELECT actor FROM reviews WHERE document_id=$1 AND version=$2",
        [doc.id, version],
      );
      if (previous.rows.some((r) => r.actor === actor.id))
        throw Error("Two independent reviewers are required");
      await c.query(
        "INSERT INTO reviews(document_id,version,role,actor,approved,note) VALUES($1,$2,$3,$4,$5,$6)",
        [
          doc.id,
          version,
          actor.role,
          actor.id,
          action !== "reject",
          note.slice(0, 1200),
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
        if (doc.path === "settings/site")
          throw Error(
            "Site settings must have a released revision. Publish a replacement.",
          );
        if (doc.kind === "redirect")
          await c.query("DELETE FROM redirects WHERE source=$1", [
            doc.path.slice("redirect/".length),
          ]);
        published = null;
        state = action === "archive" ? "ARCHIVED" : "UNPUBLISHED";
      }
      await c.query(
        "INSERT INTO releases(document_id,version,previous,actor,action) VALUES($1,$2,$3,$4,$5)",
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
