import { requireWriteTarget } from "./target";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { database, transaction } from "../../src/db/connect";
import { normalizeGlobalProgrammePartner } from "../../src/content/global-programme-partners";
const file = process.argv[2],
  apply = process.argv.includes("--apply");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
async function run() {
  if (apply) requireWriteTarget("import");
  if (!file || file.startsWith("-"))
    throw Error("Specify the protected Sanity export .tar.gz");
  const rows = execFileSync("python3", ["scripts/cms/read-export.py", file], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
  })
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const assets = new Map(
    rows.filter((r) => r.type === "asset").map((r) => [r.name, r]),
  );
  const docs = rows.filter((r) => r.type === "document").map((r) => r.value);
  const report = {
    documents: docs.length,
    assets: assets.size,
    drafts: docs.filter((d) => d._id.startsWith("drafts.")).length,
    inserted: 0,
    unchanged: 0,
    review: 0,
  };
  for (const d of docs) {
    if (
      d.logo?._sanityAsset &&
      !assets.has(d.logo._sanityAsset.replace("image@file://./", ""))
    )
      throw Error("Missing referenced asset");
  }
  const dryRunComplete = new Error("dry-run-complete");
  try {
    await transaction(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(628741)");
      for (const r of rows.filter((r) => r.type !== "document")) {
        const key = r.type === "asset" ? r.name : "assets.json",
          digest = r.sha256 ?? hash(JSON.stringify(r.value));
        const old = await c.query(
          "SELECT source_hash FROM migration_records WHERE source_id=$1",
          [key],
        );
        if (old.rowCount && old.rows[0].source_hash !== digest)
          throw Error("Asset manifest changed; reconcile delta");
        await c.query(
          "INSERT INTO migration_records(source_id,source_rev,source_hash,raw,object_bytes,asset_hash) VALUES($1,'export',$2,$3,$4,$5) ON CONFLICT DO NOTHING",
          [
            key,
            digest,
            r.value ?? { name: key },
            r.bytes ? Buffer.from(r.bytes, "base64") : null,
            r.sha256 ?? null,
          ],
        );
      }
      for (const d of docs) {
        const digest = hash(JSON.stringify(d)),
          old = await c.query(
            "SELECT source_hash FROM migration_records WHERE source_id=$1",
            [d._id],
          );
        if (old.rowCount) {
          if (old.rows[0].source_hash !== digest)
            throw Error(
              "Source revision changed; reconcile editorial changes before import",
            );
          report.unchanged++;
          continue;
        }
        let id = null;
        if (
          d._type === "partnerCompany" &&
          !d._id.startsWith("drafts.") &&
          d.lifecycle === "published" &&
          d.displayOnGlobalProgrammes === true &&
          d.logo?.approvalStatus === "approved" &&
          d.logo.visibility === "public"
        ) {
          const asset = assets.get(
            d.logo._sanityAsset.replace("image@file://./", ""),
          );
          if (!asset) throw Error("Missing partner logo");
          const bytes = Buffer.from(asset.bytes, "base64");
          const derivative = await sharp(bytes, { limitInputPixels: 16000000 })
            .webp()
            .toBuffer({ resolveWithObject: true });
          const media = await c.query(
            "INSERT INTO media(checksum,original,derivative,mime,width,height,name,rights,alt,actor,status) VALUES($1,$2,$3,'image/webp',$4,$5,$6,$7,$8,'migration','APPROVED') ON CONFLICT(checksum) DO UPDATE SET checksum=excluded.checksum RETURNING id,status",
            [
              asset.sha256,
              bytes,
              derivative.data,
              derivative.info.width,
              derivative.info.height,
              "Partner logo",
              "Approved public asset on source revision " + d._rev,
              d.logo.alt,
            ],
          );
          if (media.rows[0].status !== "APPROVED")
            throw Error("Previously withdrawn asset requires review");
          const partner = normalizeGlobalProgrammePartner({
            ...d,
            slug: d.slug.current,
            logo: { ...d.logo, src: "/media/" + media.rows[0].id },
          });
          if (!partner) throw Error("Invalid approved partner record");
          const doc = await c.query(
            "INSERT INTO documents(kind,path) VALUES('partner',$1) RETURNING id",
            ["partner/" + partner.slug],
          );
          id = doc.rows[0].id;
          await c.query(
            "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,1,$2,$3,'migration')",
            [id, partner, hash(JSON.stringify(partner))],
          );
          await c.query(
            "UPDATE documents SET draft=1,published=1,state='PUBLISHED' WHERE id=$1",
            [id],
          );
          await c.query(
            "INSERT INTO releases(document_id,version,actor,action) VALUES($1,1,'migration','publish')",
            [id],
          );
        } else report.review++;
        await c.query(
          "INSERT INTO migration_records(source_id,source_rev,source_hash,raw,document_id) VALUES($1,$2,$3,$4,$5)",
          [d._id, d._rev, digest, d, id],
        );
        report.inserted++;
      }
      if (!apply) throw dryRunComplete;
    });
  } catch (error) {
    if (error !== dryRunComplete) throw error;
  }
  console.log(
    JSON.stringify({ mode: apply ? "apply" : "dry-run", ...report }, null, 2),
  );
}
run().finally(() => process.env.DATABASE_URL && database().end());
