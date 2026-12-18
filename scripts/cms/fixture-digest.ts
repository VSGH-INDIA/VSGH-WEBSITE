import { database, transaction } from "../../src/db/connect";
import { createHash } from "node:crypto";

// Compare independently computed digests for the public review seed. No row
// contents or input files cross environments. Exclude all private tables.
async function fingerprint() {
  const digest = createHash("sha256");
  await transaction(async (client) => {
    await client.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
    );
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    for (const table of ["documents", "revisions", "releases"] as const) {
      const {
        rows: [summary],
      } = await client.query(`
        SELECT count(*) AS total, encode(sha256(string_agg(h, ''::bytea ORDER BY h)), 'hex') AS digest
        FROM (SELECT sha256(convert_to(to_jsonb(t)::text, 'UTF8')) AS h FROM ${table} t) records
      `);
      digest.update(table).update(summary.total).update(summary.digest);
      console.log(table, summary.total);
    }
  });
  console.log("Public fixture SHA-256", digest.digest("hex"));
}
fingerprint().finally(() => database().end());
