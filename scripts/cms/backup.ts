import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { database, transaction } from "../../src/db/connect";
const tables = [
  "users",
  "accounts",
  "sessions",
  "verification_token",
  "staff",
  "documents",
  "revisions",
  "reviews",
  "releases",
  "audit_events",
  "media",
  "enquiries",
  "enquiry_events",
  "outbox",
  "migration_records",
  "tenants",
  "memberships",
  "tickets",
  "ticket_messages",
  "customer_projects",
  "agreements",
  "previews",
  "rate_windows",
  "redirects",
  "route_aliases",
] as const;
type Snapshot = Record<string, Record<string, unknown>[]>;
const checksum = (r: unknown) =>
  createHash("sha256").update(JSON.stringify(r)).digest("hex");
async function run() {
  const [mode, file] = process.argv.slice(2);
  if (!file || !["backup", "restore", "verify"].includes(mode ?? ""))
    throw Error("Specify backup|restore|verify and a protected file");
  if (mode === "backup" || mode === "verify") {
    const snapshot: Snapshot = {};
    const schema = await transaction(async (c) => {
      await c.query(
        "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );
      const inventory = (
        await c.query(
          "SELECT tablename FROM pg_tables WHERE schemaname=current_schema() AND tablename<>'schema_migrations' ORDER BY tablename",
        )
      ).rows.map((r) => r.tablename);
      if (JSON.stringify([...tables].sort()) !== JSON.stringify(inventory))
        throw Error("Unexpected schema inventory");
      for (const table of tables) {
        snapshot[table] = (
          await c.query(
            "SELECT to_jsonb(t) AS row FROM " +
              table +
              " t ORDER BY to_jsonb(t)::text",
          )
        ).rows.map((r) => r.row);
      }
      return (
        await c.query("SELECT name,hash FROM schema_migrations ORDER BY name")
      ).rows;
    });
    const digest = checksum({ schema, snapshot });
    if (mode === "backup")
      await writeFile(file, JSON.stringify({ schema, snapshot, digest }), {
        flag: "wx",
        mode: 0o600,
      });
    else if (JSON.parse(await readFile(file, "utf8")).digest !== digest)
      throw Error("Restored data differs");
    console.log(mode, tables.length, "tables", digest);
    return;
  }
  const { schema, snapshot, digest } = JSON.parse(
    await readFile(file, "utf8"),
  ) as { schema: unknown; snapshot: Snapshot; digest: string };
  if (checksum({ schema, snapshot }) !== digest)
    throw Error("Backup integrity failure");
  await transaction(async (c) => {
    if (
      JSON.stringify(
        (await c.query("SELECT name,hash FROM schema_migrations ORDER BY name"))
          .rows,
      ) !== JSON.stringify(schema)
    )
      throw Error("Migration version mismatch");
    for (const t of tables) {
      await c.query("LOCK TABLE " + t + " IN ACCESS EXCLUSIVE MODE");
      if ((await c.query("SELECT 1 FROM " + t + " LIMIT 1")).rowCount)
        throw Error("Restore requires an empty migrated database");
    }
    for (const table of tables) {
      for (const row of snapshot[table] ?? []) {
        const data =
          table === "documents"
            ? { ...row, draft: null, published: null }
            : row;
        await c.query(
          "INSERT INTO " +
            table +
            " OVERRIDING SYSTEM VALUE SELECT * FROM jsonb_populate_record(NULL::" +
            table +
            ",$1::jsonb)",
          [JSON.stringify(data)],
        );
      }
    }
    for (const row of snapshot.documents ?? [])
      await c.query("UPDATE documents SET draft=$1,published=$2 WHERE id=$3", [
        row.draft,
        row.published,
        row.id,
      ]);
    for (const t of ["audit_events", "enquiry_events"])
      await c.query(
        "SELECT setval(pg_get_serial_sequence($1,'id'),COALESCE(max(id),1),count(*)>0) FROM " +
          t,
        [t],
      );
  });
  console.log("Restored", tables.length, "tables");
}
run().finally(() => database().end());
