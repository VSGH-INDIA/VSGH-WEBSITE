import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { database } from "../../src/db/connect";
import { normalizeGlobalProgrammePartner } from "../../src/content/global-programme-partners";
import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";
const hash = (b: Buffer | string) =>
  createHash("sha256").update(b).digest("hex");
async function verify() {
  const path = process.argv[2];
  if (!path) throw Error("Supply the source archive.");
  const source = execFileSync("python3", ["scripts/cms/read-export.py", path], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
  })
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  const exportedIds = new Set(
    source.filter((r) => r.type === "document").map((r) => r.value._id),
  );
  const previousIds = (
    await database().query(
      "SELECT source_id FROM migration_records WHERE raw ? '_id'",
    )
  ).rows;
  const absentFromSource = previousIds.filter(
    (r) => !exportedIds.has(r.source_id),
  ).length;
  let assets = 0,
    partners = 0,
    drafts = 0,
    pending = 0;
  const db = database();
  for (const row of source) {
    if (row.type === "asset") {
      const {
        rows: [r],
      } = await db.query(
        "SELECT asset_hash,object_bytes FROM migration_records WHERE source_id=$1",
        [row.name],
      );
      assert.equal(r.asset_hash, row.sha256);
      assert.equal(hash(r.object_bytes), row.sha256);
      assets++;
      continue;
    }
    if (row.type !== "document") continue;
    const d = row.value;
    const {
      rows: [r],
    } = await db.query(
      "SELECT m.source_hash,m.raw,d.published,v.payload FROM migration_records m LEFT JOIN documents d ON d.id=m.document_id LEFT JOIN revisions v ON v.document_id=d.id AND v.version=d.published WHERE m.source_id=$1",
      [d._id],
    );
    assert.equal(r.source_hash, hash(JSON.stringify(d)));
    assert(isDeepStrictEqual(r.raw, d), "Source fields differ");
    if (d._id.startsWith("drafts.")) {
      assert.equal(r.published, null);
      drafts++;
      continue;
    }
    if (!r.published) {
      pending++;
      continue;
    }
    if (d._type === "partnerCompany") {
      const {
        rows: [media],
      } = await db.query(
        "SELECT original,checksum,status FROM media WHERE id=$1",
        [r.payload.logo.src.slice(7)],
      );
      const asset = source.find(
        (a) =>
          a.type === "asset" &&
          a.name === d.logo._sanityAsset.replace("image@file://./", ""),
      );
      assert.equal(media.status, "APPROVED");
      assert.equal(media.checksum, asset.sha256);
      assert.equal(hash(media.original), asset.sha256);
      assert(
        isDeepStrictEqual(
          r.payload,
          JSON.parse(
            JSON.stringify(
              normalizeGlobalProgrammePartner({
                ...d,
                slug: d.slug.current,
                logo: { ...d.logo, src: r.payload.logo.src },
              }),
            ),
          ),
        ),
        "Published partner fields differ",
      );
      partners++;
    }
  }
  console.log(
    JSON.stringify(
      {
        sourceDocuments: source.filter((a) => a.type === "document").length,
        matchedAssets: assets,
        matchedPublishedPartners: partners,
        preservedDrafts: drafts,
        reviewRequired: pending,
        absentFromSource,
        codeSeeded: (
          await db.query(
            "SELECT count(*)::int n FROM revisions WHERE actor='code-baseline'",
          )
        ).rows[0].n,
      },
      null,
      2,
    ),
  );
  if (pending || absentFromSource) process.exitCode = 2;
}
verify().finally(() => database().end());
