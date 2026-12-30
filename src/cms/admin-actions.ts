"use server";
import { directoryChange, Feedback } from "./directory";
import { ZodError } from "zod";
import { work } from "./work";
import { revalidatePath } from "next/cache";
import { staff, identity, mutationOriginAllowed } from "./access";
import { edit, actions } from "./editorial";
import { partnerSchema } from "./partner";
import { randomUUID } from "node:crypto";
import {
  collectionDraft,
  collectionSchemas,
  type CollectionKind,
} from "./collections";
import { contentSchema, categories, validateEntry } from "./model";
import { audit, database, transaction } from "@/db/connect";
import sharp from "sharp";
import { createHash } from "node:crypto";
const value = (f: FormData, k: string) => String(f.get(k) ?? "");
export async function changeContent(_: string, f: FormData) {
  const actor = await staff();
  if (!actor || !(await mutationOriginAllowed())) return "Access denied.";
  try {
    const path = value(f, "path"),
      action = actions.find((a) => a === value(f, "action"));
    if (!action) return "Unknown action.";
    if (
      ["publish", "unpublish", "archive", "rollback"].includes(action) &&
      value(f, "confirmed") !== "on"
    )
      return "Confirm the public change before continuing.";
    const raw = value(f, "payload");
    if (raw.length > 150000) return "Content exceeds the size limit.";
    const result = await edit(
      actor,
      path,
      Number(value(f, "version")),
      action,
      action === "save" ? JSON.parse(raw) : undefined,
      Number(value(f, "target")),
      value(f, "note"),
    );
    if (["publish", "unpublish", "archive", "rollback"].includes(action)) {
      try {
        await refreshRelease(path);
      } catch {
        return "Release committed. Refresh pending. Use Retry refresh in Version history.";
      }
    }
    revalidatePath("/admin", "layout");
    return "Saved · " + result.state + " · revision " + result.draft;
  } catch (e) {
    if (e instanceof ZodError)
      return e.issues
        .map((i) => i.path.join(" › ") + ": " + i.message)
        .join(" · ");
    const m = e instanceof Error ? e.message : "";
    return /^(Site settings must|Access denied|Revision changed|An independent|Both reviews|Image requires|Release each|Two independent|Save a new|Content is ineligible|Select a previously|Controlled identifier|Enter a value|Specify scope|Networking services)/.test(
      m,
    )
      ? m
      : "Change rejected. Check the fields, revision and approval state.";
  }
}
async function refreshRelease(path: string) {
  const pending = await database().query(
    "select p.release_id from publication_checks p join releases r on r.id=p.release_id join documents d on d.id=r.document_id where p.refreshed_at is null and (d.path=$1 or d.id=(select document_id from route_aliases where path=$1))",
    [path],
  );
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  await database().query(
    "update publication_checks set refreshed_at=now() where release_id=any($1::uuid[])",
    [pending.rows.map((r) => r.release_id)],
  );
}
export async function manage(_: string, f: FormData) {
  const actor = await staff();
  if (!actor || !(await mutationOriginAllowed())) return "Access denied.";
  const action = value(f, "action"),
    id = value(f, "id");
  try {
    if (
      action === "refresh" &&
      ["publisher", "administrator"].includes(actor.role)
    ) {
      await refreshRelease(value(f, "path"));
      revalidatePath("/admin", "layout");
      return "Refresh complete.";
    }
    await transaction(async (c) => {
      if (
        action === "duplicate" &&
        ["editor", "administrator"].includes(actor.role)
      ) {
        const path = "/it-solutions/" + value(f, "slug");
        const base = (
          await c.query(
            "select payload from documents d join revisions r on r.document_id=d.id and r.version=d.draft where d.id=$1 and d.kind='service'",
            [id],
          )
        ).rows[0];
        const data = {
          ...base.payload,
          canonicalPath: path,
          readiness: "ENQUIRY_ONLY",
          evidence: "",
          coverage: "",
          owner: "",
          listed: false,
        };
        validateEntry({ path, kind: "service", content: data });
        const doc = (
          await c.query(
            "insert into documents(path,kind) values($1,'service') returning id",
            [path],
          )
        ).rows[0];
        await c.query(
          "insert into revisions(document_id,version,payload,hash,actor) values($1,1,$2,$3,$4)",
          [
            doc.id,
            data,
            createHash("sha256").update(JSON.stringify(data)).digest("hex"),
            actor.id,
          ],
        );
        await c.query("update documents set draft=1 where id=$1", [doc.id]);
        await audit(c, actor.id, "duplicate", doc.id);
      } else if (
        action === "create" &&
        (actor.role === "editor" || actor.role === "administrator")
      ) {
        const kind = value(f, "kind");
        if (
          ![
            ...categories,
            "partner",
            ...Object.keys(collectionSchemas),
          ].includes(kind)
        )
          throw Error();
        const path =
            kind === "service" && value(f, "slug")
              ? "/it-solutions/" + value(f, "slug")
              : value(f, "path"),
          title = value(f, "title").trim(),
          summary = value(f, "summary").trim();
        if (
          kind === "partner" &&
          !/^partner\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)
        )
          throw Error();
        const lines = (key: string) =>
          value(f, key)
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
        const content =
          kind === "partner"
            ? partnerSchema.parse({
                id: randomUUID(),
                slug: path.slice(8),
                companyName: title,
                overview: summary,
                website: "",
                contact: { email: "" },
                locations: [{ label: "", address: "" }],
                services: [""],
                logo: {
                  src: "",
                  altText: "",
                  usage: "editorial",
                  approvalStatus: "approved",
                  visibility: "public",
                  decorative: false,
                  aspectRatio: "16/9",
                  cropMode: "contain",
                },
              })
            : kind in collectionSchemas
              ? collectionDraft(kind as CollectionKind, path, title, summary)
              : contentSchema.parse({
                  title,
                  summary,
                  seoTitle: title,
                  description: summary,
                  scope: lines("scope"),
                  deliverables: lines("deliverables"),
                  exclusions: lines("exclusions"),
                  faq: [],
                  readiness:
                    kind === "service" ? "ENQUIRY_ONLY" : "UNAVAILABLE",
                  owner: "",
                  coverage: "",
                  evidence: "",
                  listed: kind === "service",
                  image: "",
                  alt: "",
                  cta: "network-site-survey",
                  sections: kind === "homepage" ? ["services"] : [],
                  featured: [],
                });
        if (kind !== "partner" && !(kind in collectionSchemas))
          validateEntry({
            path,
            kind: kind as (typeof categories)[number],
            content: contentSchema.parse(content),
          });
        const {
          rows: [doc],
        } = await c.query(
          "INSERT INTO documents(path,kind) VALUES($1,$2) RETURNING id",
          [path, kind],
        );
        await c.query(
          "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,1,$2,$3,$4)",
          [
            doc.id,
            content,
            createHash("sha256").update(JSON.stringify(content)).digest("hex"),
            actor.id,
          ],
        );
        await c.query("UPDATE documents SET draft=1 WHERE id=$1", [doc.id]);
        await audit(c, actor.id, "create", doc.id);
      } else if (
        action === "upload" &&
        ["administrator", "editor"].includes(actor.role)
      ) {
        const file = f.get("file"),
          rights = value(f, "rights").trim(),
          alt = value(f, "alt").trim();
        if (
          !(file instanceof File) ||
          file.size > 850000 ||
          file.size < 1 ||
          !rights ||
          !alt ||
          rights.length > 500 ||
          alt.length > 180
        )
          throw Error();
        const original = Buffer.from(await file.arrayBuffer()),
          img = sharp(original, {
            limitInputPixels: 16000000,
            failOn: "warning",
          }),
          meta = await img.metadata();
        if (
          !(
            ["jpeg", "png", "webp", "avif"].includes(meta.format ?? "") ||
            (meta.format === "heif" && meta.compression === "av1")
          ) ||
          (meta.pages ?? 1) > 1
        )
          throw Error();
        const derived = await img
          .rotate()
          .resize({ width: 1800, withoutEnlargement: true })
          .webp()
          .toBuffer({ resolveWithObject: true });
        const inserted = await c.query(
          "INSERT INTO media(checksum,original,derivative,mime,width,height,name,rights,alt,actor) VALUES($1,$2,$3,'image/webp',$4,$5,$6,$7,$8,$9) RETURNING id",
          [
            createHash("sha256").update(original).digest("hex"),
            original,
            derived.data,
            derived.info.width,
            derived.info.height,
            file.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 100),
            rights,
            alt,
            actor.id,
          ],
        );
        for (const width of [480, 960]) {
          const bytes = await sharp(derived.data)
            .resize({ width, withoutEnlargement: true })
            .webp()
            .toBuffer();
          await c.query(
            "insert into media_sizes(media_id,width,bytes) values($1,$2,$3)",
            [inserted.rows[0].id, width, bytes],
          );
        }
        await audit(c, actor.id, "upload", inserted.rows[0].id);
      } else if (
        action === "media-details" &&
        ["editor", "administrator"].includes(actor.role)
      ) {
        const name = value(f, "name").trim(),
          rights = value(f, "rights").trim(),
          alt = value(f, "alt").trim();
        if (
          !name ||
          name.length > 100 ||
          /[^a-zA-Z0-9._ -]/.test(name) ||
          !rights ||
          rights.length > 500 ||
          !alt ||
          alt.length > 180
        )
          throw Error();
        const r = await c.query(
          "UPDATE media SET name=$1,rights=$2,alt=$3,actor=$4 WHERE id=$5 AND status='QUARANTINED'",
          [name, rights, alt, actor.id, id],
        );
        if (!r.rowCount) throw Error();
        await audit(c, actor.id, "edit-media-details", id);
      } else if (
        ["approve-media", "archive-media"].includes(action) &&
        ["publisher", "administrator"].includes(actor.role)
      ) {
        const {
          rows: [asset],
        } = await c.query(
          "SELECT actor,status FROM media WHERE id=$1 FOR UPDATE",
          [id],
        );
        if (!asset || asset.actor === actor.id || asset.status === "ARCHIVED")
          throw new Feedback(
            "A different publisher must review this image. Archived files cannot be approved.",
          );
        if (
          action === "archive-media" &&
          (
            await c.query(
              "SELECT 1 FROM documents d JOIN revisions r ON r.document_id=d.id AND (r.version IN (d.draft,d.published) OR EXISTS(SELECT 1 FROM releases l WHERE l.document_id=d.id AND l.version=r.version)) WHERE position($1 in r.payload::text)>0",
              ["/media/" + id],
            )
          ).rowCount
        )
          throw new Feedback(
            "This image is required by a draft, public page or prior release.",
          );
        await c.query("UPDATE media SET status=$1 WHERE id=$2", [
          action === "approve-media" ? "APPROVED" : "ARCHIVED",
          id,
        ]);
        await audit(c, actor.id, action, id);
      } else if (
        [
          "invite-staff",
          "invite-member",
          "staff",
          "cancel-invite",
          "remove-member",
        ].includes(action)
      ) {
        if (!(await identity())?.fresh)
          throw new Feedback("Sign in again to confirm this access change.");
        await directoryChange(c, actor, f);
      } else if (action === "erase" && actor.role === "administrator") {
        if (
          (
            await c.query(
              "select 1 from outbox where enquiry_id=$1 and state not in ('CANCELLED','DELIVERED_TO_MAIL_SERVER')",
              [id],
            )
          ).rowCount
        )
          throw new Feedback(
            "Reconcile outstanding notifications before erasure.",
          );
        if (!(await identity())?.fresh || value(f, "confirmation") !== id)
          throw Error();
        const deleted = await c.query(
          "DELETE FROM enquiries WHERE id=$1 AND status='CLOSED'",
          [id],
        );
        if (!deleted.rowCount) throw Error();
        await audit(c, actor.id, "erase-closed-enquiry", id);
      } else await work(c, actor, f);
    });
    revalidatePath("/admin", "layout");
    return "Saved.";
  } catch (e) {
    if (e instanceof Feedback) return e.message;
    if (action === "upload")
      return "Use a new, decodable JPEG, PNG, AVIF or WebP up to 850 KB and 16 megapixels. Check rights, alt text and existing uploads.";
    return "Change rejected. Check permissions, fields, status and existing references.";
  }
}
export async function listForEditor() {
  const actor = await staff();
  if (
    !actor ||
    !["editor", "administrator", "technical", "business", "publisher"].includes(
      actor.role,
    )
  )
    throw Error("Access denied");
  return (
    await database().query("SELECT path FROM documents ORDER BY path")
  ).rows.map((r) => r.path as string);
}
