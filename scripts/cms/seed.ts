import { requireWriteTarget } from "./target";
import { createHash } from "node:crypto";
import { database, transaction } from "../../src/db/connect";
import { networkEntries } from "../../src/content/network";
import { validateEntry } from "../../src/cms/model";
import { legacySeeds } from "../../src/cms/legacy";
const apply = process.argv.includes("--apply"),
  fixture = process.argv.includes("--local-fixture");
async function seed() {
  if (apply) requireWriteTarget("seed");
  networkEntries.forEach(validateEntry);
  if (!apply) {
    console.log(
      "Dry run:",
      networkEntries.length,
      "proposed records and",
      legacySeeds.length,
      "code baseline records",
    );
    return;
  }
  if (
    fixture &&
    (!["localhost", "127.0.0.1"].includes(
      new URL(process.env.DATABASE_URL!).hostname,
    ) ||
      process.env.VERCEL ||
      !new URL(process.env.DATABASE_URL!).pathname.endsWith("_v2"))
  )
    throw Error("Fixtures require an isolated local *_v2 database");
  await transaction(async (c) => {
    for (const e of networkEntries) {
      const r = await c.query(
        "INSERT INTO documents(path,kind) VALUES($1,$2) ON CONFLICT(path) DO NOTHING RETURNING id",
        [e.path, e.kind],
      );
      if (!r.rowCount) continue;
      const id = r.rows[0].id;
      await c.query(
        "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,1,$2,$3,$4)",
        [
          id,
          e.content,
          createHash("sha256").update(JSON.stringify(e.content)).digest("hex"),
          fixture ? "local-fixture" : "draft-seed",
        ],
      );
      const published =
        fixture && e.content.listed && e.content.readiness === "ENQUIRY_ONLY"
          ? 1
          : null;
      await c.query(
        "UPDATE documents SET draft=1,published=$2,state=$3 WHERE id=$1",
        [id, published, published ? "PUBLISHED" : "DRAFT"],
      );
      if (published)
        await c.query(
          "INSERT INTO releases(document_id,version,actor,action) VALUES($1,1,'local-fixture','publish')",
          [id],
        );
    }
    for (const e of legacySeeds) {
      const r = await c.query(
        "INSERT INTO documents(path,kind) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id",
        [e.path, e.kind],
      );
      if (!r.rowCount) continue;
      const id = r.rows[0].id;
      await c.query(
        "INSERT INTO revisions(document_id,version,payload,hash,actor) VALUES($1,1,$2,$3,'code-baseline')",
        [
          id,
          e.payload,
          createHash("sha256").update(JSON.stringify(e.payload)).digest("hex"),
        ],
      );
      await c.query(
        "UPDATE documents SET draft=1,published=$2,state=$3 WHERE id=$1",
        [
          id,
          e.kind === "legacy-home" ? null : 1,
          e.kind === "legacy-home" ? "ARCHIVED" : "PUBLISHED",
        ],
      );
    }
  });
  console.log(
    "Seed applied",
    fixture ? "to local review fixture" : "as drafts",
  );
}
seed().finally(() => process.env.DATABASE_URL && database().end());
