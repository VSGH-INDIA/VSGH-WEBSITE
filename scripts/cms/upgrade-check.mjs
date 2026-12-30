import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import pg from "pg";
const url = new URL(process.env.DATABASE_URL);
assert(
  !process.env.VERCEL &&
    url.hostname === "127.0.0.1" &&
    url.pathname.endsWith("upgrade_v2"),
);
const db = new pg.Client({ connectionString: url.href });
await db.connect();
try {
  await db.query(
    "create table schema_migrations(name text primary key,hash text not null,applied_at timestamptz not null default now())",
  );
  for (const f of readdirSync("src/db/migrations")
    .sort()
    .filter((f) => f < "007")) {
    const sql = readFileSync("src/db/migrations/" + f, "utf8");
    await db.query(sql);
    await db.query("insert into schema_migrations(name,hash) values($1,$2)", [
      f,
      createHash("sha256").update(sql).digest("hex"),
    ]);
  }
  await db.query(
    "with lead as (insert into enquiries(request_key,hash,category,details,notice,assigned) values(gen_random_uuid(),'fixture','other','{}','prior','Legacy name') returning id) insert into outbox(enquiry_id,state) select id,'DELIVERED' from lead",
  );
  await db.query(
    "with t as (insert into tenants(name) values('VSGH UAT') returning id) insert into customer_projects(tenant_id,title,summary,document_bytes) select id,'UAT','Legacy file','example' from t",
  );
  for (let i = 0; i < 2; i++)
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/cms/migrate.ts",
    ]);
  assert.equal(
    (await db.query("select * from handovers where state='RELEASED'")).rowCount,
    1,
  );
  assert.equal(
    (
      await db.query(
        "select 1 from enquiries e join outbox o on e.id=o.enquiry_id where e.assigned='Legacy name' and e.employee is null and o.state='LEGACY_UNVERIFIED'",
      )
    ).rowCount,
    1,
  );
  console.log(
    "PASS upgrade 006 to current, repeated migration, legacy assignment, file and unverified notification",
  );
} finally {
  await db.end();
}
