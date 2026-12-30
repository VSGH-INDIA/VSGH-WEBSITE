import { requireWriteTarget } from "./target";
import { readFile, writeFile } from "node:fs/promises";
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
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
  "invitations",
  "handovers",
  "principals",
  "owner_seats",
  "mailboxes",
  "delegations",
  "access_requests",
  "local_letters",
  "mail_actions",
  "thread_links",
  "service_senders",
  "local_delivery",
  "mail_sync",
  "mail_state",
  "outbox",
  "mail_events",
  "suppressions",
  "operations",
  "dependencies",
  "publication_checks",
  "media_sizes",
] as const;
type Snapshot = Record<string, Record<string, unknown>[]>;
const checksum = (r: unknown) =>
  createHash("sha256").update(JSON.stringify(r)).digest("hex");
async function run() {
  const [mode, file] = process.argv.slice(2);
  if (mode === "restore") requireWriteTarget("restore");
  if (!file || !["backup", "restore", "verify"].includes(mode ?? ""))
    throw Error("Specify backup|restore|verify and a protected file");
  if (!/^[0-9a-f]{64}$/i.test(process.env.BACKUP_KEY ?? ""))
    throw Error("Provide a separate 32-byte backup key in hexadecimal.");
  const key = Buffer.from(process.env.BACKUP_KEY!, "hex");
  if (mode === "backup") {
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
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, nonce);
    const sealed = Buffer.concat([
      cipher.update(JSON.stringify({ schema, snapshot, digest })),
      cipher.final(),
    ]);
    await writeFile(file, Buffer.concat([nonce, cipher.getAuthTag(), sealed]), {
      flag: "wx",
      mode: 0o600,
    });
    console.log(mode, tables.length, "tables", digest);
    return;
  }
  const raw = await readFile(file),
    decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const { schema, snapshot, digest } = JSON.parse(
    Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString("utf8"),
  ) as { schema: unknown; snapshot: Snapshot; digest: string };
  if (checksum({ schema, snapshot }) !== digest)
    throw Error("Backup integrity failure");
  await transaction(async (c) => {
    if (mode === "verify")
      await c.query(
        "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );
    if (
      JSON.stringify(
        (await c.query("SELECT name,hash FROM schema_migrations ORDER BY name"))
          .rows,
      ) !== JSON.stringify(schema)
    )
      throw Error("Migration version mismatch");
    if (mode === "verify") {
      snapshot.sessions = [];
      snapshot.previews = [];
      snapshot.verification_token = [];
      snapshot.operations = snapshot.operations!.filter(
        (r) => r.key !== "isolation",
      );
      const isolation = await c.query(
        "select 1 from operations where key='isolation' and status='HOLD'",
      );
      if (!isolation.rowCount) throw Error("Restore must be isolated");
      // Compare typed rows inside PostgreSQL. Session timezone and database
      // collation can change JSON timestamp strings and row order across hosts.
      const inventory = (
        await c.query(
          "SELECT tablename FROM pg_tables WHERE schemaname=current_schema() AND tablename<>'schema_migrations'",
        )
      ).rows.map((r) => r.tablename);
      if (
        JSON.stringify([...tables].sort()) !==
          JSON.stringify(inventory.sort()) ||
        JSON.stringify(Object.keys(snapshot).sort()) !==
          JSON.stringify(inventory)
      )
        throw Error("Unexpected schema inventory");
      for (const table of tables) {
        const {
          rows: [result],
        } = await c.query(
          `
          WITH original AS (
            SELECT sha256(convert_to(to_jsonb(t)::text,'UTF8')) AS hash
              FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb) t
          ), restored AS (
            SELECT sha256(convert_to(to_jsonb(t)::text,'UTF8')) AS hash FROM ${table} t ${table === "operations" ? "WHERE key<>'isolation'" : ""}
          )
          SELECT (SELECT count(*) FROM restored) AS total,
            NOT EXISTS (
              (SELECT hash FROM original EXCEPT ALL SELECT hash FROM restored)
              UNION ALL
              (SELECT hash FROM restored EXCEPT ALL SELECT hash FROM original)
            ) AS matches`,
          [JSON.stringify(snapshot[table])],
        );
        if (!result.matches)
          throw Error(
            "Restored table differs: " + table + " (" + result.total + " rows)",
          );
      }
      return;
    }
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
    await c.query(
      "delete from previews;delete from sessions;delete from verification_token;insert into operations(key,status) values('isolation','HOLD') on conflict(key) do update set status='HOLD',updated_at=now()",
    );
    for (const t of ["audit_events", "enquiry_events"])
      await c.query(
        "SELECT setval(pg_get_serial_sequence($1,'id'),COALESCE(max(id),1),count(*)>0) FROM " +
          t,
        [t],
      );
  });
  console.log(
    mode === "verify" ? "Verified" : "Restored",
    tables.length,
    "tables",
    digest,
  );
}
run().finally(() => database().end());
