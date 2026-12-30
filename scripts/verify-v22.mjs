import {
  mkdtemp,
  cp,
  rm,
  mkdir,
  symlink,
  access,
  readFile,
  writeFile,
  readdir,
} from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { runtime } from "./demo/config.mjs";
import pg from "pg";
process.umask(0o077);
assert(!process.env.VERCEL && process.platform === "darwin");
const temp = await mkdtemp("/tmp/vsgh22-");
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  NEXT_TELEMETRY_DISABLED: "1",
  VSGH_FIXTURE_DIR: temp,
  ...(process.env.VSGH_ARCHIVE
    ? { VSGH_ARCHIVE: process.env.VSGH_ARCHIVE }
    : {}),
  ...(process.env.VSGH_SNAPSHOT_FILE
    ? { VSGH_SNAPSHOT_FILE: process.env.VSGH_SNAPSHOT_FILE }
    : {}),
  VSGH_REHEARSAL: "1",
  VSGH_EVIDENCE: process.env.VSGH_EVIDENCE || join(temp, "evidence"),
};
const run = async (cmd, args, opt = {}) => {
  const child = spawn(cmd, args, { env, stdio: "inherit", ...opt });
  assert.equal((await once(child, "exit"))[0], 0, cmd + " " + args[0]);
};
let proc;
const ready = async () => {
  proc = spawn(process.execPath, ["scripts/demo/server.mjs"], {
    env,
    stdio: "inherit",
  });
  for (let n = 0; n < 150; n++) {
    assert.equal(proc.exitCode, null);
    try {
      await access(join(temp, "control.sock"));
      return;
    } catch {
      await delay(400);
    }
  }
  throw Error("Startup timed out");
};
const stop = async () => {
  if (proc && proc.exitCode === null) {
    const ended = once(proc, "exit");
    proc.kill("SIGTERM");
    await ended;
  }
};
try {
  if (!process.argv.includes("--built"))
    await run("npm", ["run", "verify:v21"]);
  await mkdir(env.VSGH_EVIDENCE, { recursive: true });
  try {
    await access(join(runtime, "node_modules/embedded-postgres"));
    await symlink(runtime, join(temp, "runtime"));
  } catch {
    await cp("scripts/verification", join(temp, "runtime"), {
      recursive: true,
    });
    await run("npm", ["ci"], { cwd: join(temp, "runtime") });
  }
  await cp(".next/standalone", join(temp, "app"), {
    recursive: true,
    verbatimSymlinks: true,
  });
  await cp(".next/static", join(temp, "app/.next/static"), { recursive: true });
  await cp("public", join(temp, "app/public"), { recursive: true });
  await ready();
  const connection = {
    database: "owner22_demo_v2",
    host: "127.0.0.1",
    user: "postgres",
    port: 54249,
    password: await readFile(join(temp, "db-key"), "utf8"),
  };
  const fetchRows = async (sql) => {
    const db = new pg.Client(connection);
    await db.connect();
    try {
      return (await db.query(sql)).rows;
    } finally {
      await db.end();
    }
  };
  const test = async (...args) => run("node", args);
  await test("scripts/demo/verify-mail.mjs");
  await test("scripts/demo/check.mjs", "--tour");
  await cp(join(temp, "tour"), join(env.VSGH_EVIDENCE, "tour"), {
    recursive: true,
  });
  await test("scripts/demo/verify-mail.mjs", "--register");
  await fetchRows(
    "insert into local_letters(box,folder,thread,sender,recipients,subject,body) values('dispatch','Inbox','dispatch','test@example.invalid',array['dispatch@vsghindia.com'],'New mailbox','First message')",
  );
  await test("scripts/demo/verify-mail.mjs", "--matrix");
  await test("scripts/demo/verify-mail.mjs", "--visual");
  const count = await fetchRows(
    "select count(*)::int n from local_delivery where body like 'V22-08 %'",
  );
  assert.equal(count[0].n, 18);
  const fourth = await Promise.allSettled(
    [1, 2].map(() =>
      fetchRows(
        "insert into owner_seats(seat,principal) select 4,id from principals where subject='reserve'",
      ),
    ),
  );
  assert(
    fourth.every((x) => x.status === "rejected" && x.reason.code === "23514"),
  );
  console.log("PASS V22-03 concurrent fourth-seat rejection");
  const checked = await fetchRows(
    "select count(*)::int n from enquiries e where e.category in ('network-site-survey','network-rfq') and (select count(*) from outbox o where o.enquiry_id=e.id and o.event_kind in ('INTAKE','RECEIPT') and o.state='PROVIDER_ACCEPTED')=2",
  );
  assert(checked[0].n >= 2);
  const dbURL =
    "postgres://postgres:" + connection.password + "@127.0.0.1:54249/";
  const vars = {
    ...env,
    DATABASE_URL: dbURL + connection.database,
    BACKUP_KEY: randomBytes(32).toString("hex"),
  };
  const backup = join(temp, "protected.bin");
  const cms = (file, ...args) =>
    run("node", ["--import", "tsx", "scripts/cms/" + file + ".ts", ...args], {
      env: vars,
    });
  await cms("backup", "backup", backup);
  await fetchRows("create database recovery22_v2");
  vars.DATABASE_URL = dbURL + "recovery22_v2";
  await cms("migrate");
  await cms("migrate");
  await cms("backup", "restore", backup);
  await cms("backup", "verify", backup);
  console.log("PASS V22-15 populated encrypted restore and repeat migration");
  await fetchRows("create database seats22_v2");
  vars.DATABASE_URL = dbURL + "seats22_v2";
  vars.VSGH_WORKSPACES = "true";
  vars.GRAPH_TENANT_ID = randomUUID();
  vars.OIDC_ISSUER = "https://identity.example.invalid";
  await cms("migrate");
  const people = [1, 2, 3].map((n) => ({
    name: "Fictional Owner " + n,
    subject: "subject-" + n,
    email: "owner" + n + "@example.invalid",
    objectId: randomUUID(),
  }));
  const ids = people.map((p) => p.objectId);
  const roster = join(temp, "seats.json");
  await writeFile(
    roster,
    JSON.stringify({
      environment: "local",
      issuer: vars.OIDC_ISSUER,
      tenant: vars.GRAPH_TENANT_ID,
      operator: "fixture",
      approval: "fixture-22",
      owners: people,
      boxes: ["sales", "info", "careers", "engineering", "nayak"].map((id) => ({
        id,
        name: id,
        objectId: randomUUID(),
        signature: id + " team",
        evidence: "local-" + id,
        checked: new Date().toISOString(),
        fullAccess: ids,
        sendAs: ids,
        sentCopy: true,
      })),
      senders: ["notifications", "enquiries"].map((id) => ({
        address: id + "@notify.vsghindia.com",
        evidence: "fictional",
      })),
    }),
    { mode: 0o600 },
  );
  await cms("owners", roster, "dry-run");
  for (const mode of ["apply", "apply", "reconcile"])
    await cms("owners", roster, mode);
  const rosterDb = new pg.Client({ connectionString: vars.DATABASE_URL });
  await rosterDb.connect();
  try {
    const stats = (
      await rosterDb.query(
        "select (select count(*)::int from access_requests) invites,(select count(*)::int from delegations) grants,(select count(*)::int from owner_seats) active,(select count(*)::int from outbox) jobs",
      )
    ).rows[0];
    assert.deepEqual(stats, { invites: 3, grants: 15, active: 0, jobs: 3 });
  } finally {
    await rosterDb.end();
  }
  console.log(
    "PASS V22-03 bootstrap dry-run, apply twice, reconcile, three invites, zero active before MFA",
  );
  const before = await fetchRows(
    "select id,version from local_letters where folder in ('Sent','Drafts') order by id",
  );
  assert(before.length >= 11);
  await stop();
  await ready();
  assert.deepEqual(
    await fetchRows(
      "select id,version from local_letters where folder in ('Sent','Drafts') order by id",
    ),
    before,
  );
  console.log("PASS persistent drafts and Sent after restart");
  if (!process.argv.includes("--focused")) await test("scripts/demo/check.mjs");
  for (const file of await readdir(temp))
    if (/^navigation.*\.json$/.test(file))
      await cp(join(temp, file), join(env.VSGH_EVIDENCE, file));
  await test("scripts/demo/verify-mail.mjs", "--extended");
} finally {
  await stop();
  await rm(temp, { recursive: true, force: true });
}
