"use server";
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
    revalidatePath("/admin", "layout");
    return "Saved · " + result.state + " · revision " + result.draft;
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return /^(Site settings must|Access denied|Revision changed|An independent|Both reviews|Image requires|Release each|Two independent|Save a new|Content is ineligible|Select a previously|Controlled identifier|Enter a value|Specify scope|Networking services)/.test(
      m,
    )
      ? m
      : "Change rejected. Check the fields, revision and approval state.";
  }
}
export async function manage(_: string, f: FormData) {
  const actor = await staff();
  if (!actor || !(await mutationOriginAllowed())) return "Access denied.";
  const action = value(f, "action"),
    id = value(f, "id"),
    note = value(f, "note").trim().slice(0, 1200);
  try {
    await transaction(async (c) => {
      if (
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
        const path = value(f, "path"),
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
                  readiness: "UNAVAILABLE",
                  owner: "",
                  coverage: "",
                  evidence: "",
                  listed: false,
                  image: "",
                  alt: "",
                  cta: "network-rfq",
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
          !["jpeg", "png", "webp", "avif"].includes(meta.format ?? "") ||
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
        } = await c.query("SELECT actor FROM media WHERE id=$1 FOR UPDATE", [
          id,
        ]);
        if (!asset || asset.actor === actor.id) throw Error();
        if (
          action === "archive-media" &&
          (
            await c.query(
              "SELECT 1 FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version IN (d.draft,d.published) WHERE position($1 in r.payload::text)>0",
              ["/media/" + id],
            )
          ).rowCount
        )
          throw Error();
        await c.query("UPDATE media SET status=$1 WHERE id=$2", [
          action === "approve-media" ? "APPROVED" : "ARCHIVED",
          id,
        ]);
        await audit(c, actor.id, action, id);
      } else if (
        action === "lead" &&
        ["operator", "administrator"].includes(actor.role)
      ) {
        const status = value(f, "status");
        if (
          ![
            "NEW",
            "ASSIGNED",
            "CONTACTED",
            "QUALIFIED",
            "QUOTED",
            "WON",
            "LOST",
            "CLOSED",
          ].includes(status)
        )
          throw Error();
        const r = await c.query(
          "UPDATE enquiries SET status=$2,assigned=$3,follow_up=$4 WHERE id=$1",
          [
            id,
            status,
            value(f, "assigned").slice(0, 120) || null,
            value(f, "follow_up") || null,
          ],
        );
        if (!r.rowCount) throw Error();
        await c.query(
          "INSERT INTO enquiry_events(enquiry_id,actor,action,note) VALUES($1,$2,$3,$4)",
          [id, actor.id, status, note],
        );
        await audit(c, actor.id, "lead-status", id);
      } else if (
        action === "retry" &&
        ["operator", "administrator"].includes(actor.role)
      ) {
        const r = await c.query(
          "UPDATE outbox SET state='PENDING',next_attempt=now() WHERE enquiry_id=$1 AND state='FAILED' AND created_at>now()-interval '23 hours'",
          [id],
        );
        if (!r.rowCount) throw Error();
        await audit(c, actor.id, "retry", id);
      } else if (action === "erase" && actor.role === "administrator") {
        if (!(await identity())?.fresh || value(f, "confirmation") !== id)
          throw Error();
        const deleted = await c.query(
          "DELETE FROM enquiries WHERE id=$1 AND status='CLOSED'",
          [id],
        );
        if (!deleted.rowCount) throw Error();
        await audit(c, actor.id, "erase-closed-enquiry", id);
      } else if (action === "staff" && actor.role === "administrator") {
        if (!(await identity())?.fresh) throw Error("Reauthenticate");
        const role = value(f, "role"),
          subject = value(f, "subject").trim(),
          issuer = process.env.OIDC_ISSUER;
        if (
          !issuer ||
          !subject ||
          subject.length > 240 ||
          ![
            "administrator",
            "editor",
            "technical",
            "business",
            "publisher",
            "operator",
            "auditor",
          ].includes(role)
        )
          throw Error();
        const account = await c.query(
          'SELECT "userId" FROM accounts WHERE "providerAccountId"=$1 AND provider=$2',
          [subject, (await import("./access")).providerId(issuer)],
        );
        if (account.rows.some((r) => r.userId === actor.id)) throw Error();
        await c.query(
          "INSERT INTO staff(issuer,subject,role,active) VALUES($1,$2,$3,$4) ON CONFLICT(issuer,subject) DO UPDATE SET role=excluded.role,active=excluded.active,updated_at=now()",
          [issuer, subject, role, f.get("active") === "on"],
        );
        for (const a of account.rows)
          await c.query('DELETE FROM sessions WHERE "userId"=$1', [a.userId]);
        await audit(c, actor.id, "staff-access", subject);
      } else throw Error();
    });
    revalidatePath("/admin", "layout");
    return "Saved.";
  } catch {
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
