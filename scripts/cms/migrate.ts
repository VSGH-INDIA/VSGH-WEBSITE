import { requireWriteTarget } from "./target";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { database, transaction } from "../../src/db/connect";
async function run() {
  requireWriteTarget("migrate");
  await transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(628740)");
    await c.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,hash text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const name of (await readdir("src/db/migrations")).sort()) {
      const sql = await readFile("src/db/migrations/" + name, "utf8"),
        hash = createHash("sha256").update(sql).digest("hex");
      const existing = await c.query(
        "SELECT hash FROM schema_migrations WHERE name=$1",
        [name],
      );
      if (existing.rowCount) {
        if (existing.rows[0].hash !== hash)
          throw Error("Previously applied migration changed");
        continue;
      }
      await c.query(sql);
      await c.query("INSERT INTO schema_migrations(name,hash) VALUES($1,$2)", [
        name,
        hash,
      ]);
      console.log("Applied", name);
    }
  });
}
run().finally(() => database().end());
