import { spawn } from "node:child_process";
import {
  mkdtemp,
  cp,
  rm,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import pg from "pg";

assert(
  !process.env.VERCEL &&
    !(await readdir(".")).some((n) =>
      /^\.env($|\.(local|production|test)(\.|$))/.test(n),
    ),
  "Use a clean local checkout without env files.",
);
const temp = await mkdtemp(join(tmpdir(), "vsgh-"));
const evidence = process.env.VSGH_EVIDENCE
  ? resolve(process.env.VSGH_EVIDENCE)
  : join(temp, "evidence");
const base = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR ?? tmpdir(),
  NEXT_TELEMETRY_DISABLED: "1",
};
const secret = () => randomBytes(32).toString("hex");
const env = { ...base };
const start = (cmd, args, vars = env, stdio = "inherit") =>
  spawn(cmd, args, { env: vars, stdio });
async function run(cmd, args, vars = env) {
  const p = start(cmd, args, vars);
  const [status] = await once(p, "exit");
  if (status !== 0) throw Error(cmd + " " + args[0] + " failed");
}
const npm = (name, ...args) => run("npm", ["run", name, ...args]);
const cms = (name, ...args) =>
  run("node", ["scripts/cms/" + name + ".mjs", ...args]);
async function port() {
  const s = createServer();
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const p = String(s.address().port);
  s.close();
  return p;
}
const services = [];
async function service(args, vars, url) {
  const proc = start("node", args, vars, "ignore");
  services.push(proc);
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) throw Error("Fixture service failed to start");
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return;
    } catch {}
    await delay(250);
  }
  throw Error("No ready response from fixture");
}
let postgres;
try {
  await mkdir(evidence, { recursive: true });
  await cp("scripts/verification", temp, { recursive: true });
  const installation = spawn("npm", ["ci"], {
    cwd: temp,
    env: base,
    stdio: "inherit",
  });
  assert.equal((await once(installation, "exit"))[0], 0);
  const req = createRequire(join(temp, "package.json"));
  const { default: Embedded } = await import(
    pathToFileURL(req.resolve("embedded-postgres"))
  );
  const password = secret(),
    dbPort = await port();
  postgres = new Embedded({
    port: Number(dbPort),
    user: "postgres",
    password,
    databaseDir: join(temp, "pg"),
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  await postgres.initialise();
  await postgres.start();
  const db = (name) =>
    "postgres://postgres:" + password + "@127.0.0.1:" + dbPort + "/" + name;
  for (const name of ["uat_v2", "uat_test", "restore_v2", "upgrade_v2"]) {
    await postgres.createDatabase(name);
    env.DATABASE_URL = db(name);
    if (name === "upgrade_v2") await cms("upgrade-check");
    else await npm("cms:migrate");
  }
  Object.assign(env, {
    DATABASE_URL: db("uat_v2"),
    VSGH_TEST_DATABASE_URL: db("uat_test"),
    VSGH_SYNTHETIC_PARTNER: "1",
    VSGH_EVIDENCE: evidence,
  });
  if (process.env.VSGH_ARCHIVE) {
    const before = { ...env };
    await postgres.createDatabase("source_v2");
    env.DATABASE_URL = db("source_v2");
    delete env.VSGH_SYNTHETIC_PARTNER;
    await npm("cms:migrate");
    await npm("cms:seed", "--", "--apply");
    for (let i = 0; i < 2; i++)
      await npm("cms:import", "--", process.env.VSGH_ARCHIVE, "--apply");
    await npm("cms:reconcile", "--", process.env.VSGH_ARCHIVE);
    Object.assign(env, before);
  }
  const fixture = join(temp, "fiction.tar.gz");
  await npm("cms:seed", "--", "--apply", "--local-fixture");
  await run("python3", ["scripts/cms/fixture-partner.py", fixture]);
  for (const flags of [[], ["--apply"], ["--apply"]])
    await npm("cms:import", "--", fixture, ...flags);
  await npm("cms:reconcile", "--", fixture);
  await cms("verify-migration");
  await npm("verify:release", "--", join(evidence, "routes.json"));
  for (const name of ["format:check", "lint", "typecheck", "test", "build"])
    await npm(name);
  await cp("public", ".next/standalone/public", { recursive: true });
  await cp(".next/static", ".next/standalone/.next/static", {
    recursive: true,
  });
  const standalone = [".next/standalone/server.js"];
  if (process.env.VSGH_SNAPSHOT_FILE) {
    const { VSGH_PUBLIC_RELEASE_20261218 } = parseEnv(
      await readFile(process.env.VSGH_SNAPSHOT_FILE, "utf8"),
    );
    assert(VSGH_PUBLIC_RELEASE_20261218);
    const origin = "http://127.0.0.1:4271";
    await service(
      standalone,
      {
        ...base,
        VSGH_PUBLIC_RELEASE_20261218,
        HOSTNAME: "127.0.0.1",
        PORT: "4271",
      },
      origin,
    );
    await run("node", ["scripts/verify-public-release.mjs"], {
      ...base,
      PUBLIC_TEST_ORIGIN: origin,
    });
  } else
    console.log(
      "Snapshot check NOT RUN. Set VSGH_SNAPSHOT_FILE to the protected projection env file.",
    );
  const cert = join(temp, "cert.pem");
  await run("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    join(temp, "key.pem"),
    "-out",
    cert,
    "-days",
    "1",
    "-subj",
    "/CN=localhost",
    "-addext",
    "subjectAltName=DNS:localhost,IP:127.0.0.1",
  ]);
  const issuerPort = await port(),
    appPort = await port(),
    origin = "http://127.0.0.1:" + appPort;
  Object.assign(env, {
    OIDC_ISSUER: "https://localhost:" + issuerPort,
    VSGH_FIXTURE_PORT: issuerPort,
    OIDC_CLIENT_ID: "local-vsgh",
    OIDC_CLIENT_SECRET: secret(),
    AUTH_URL: origin,
    AUTH_SECRET: secret(),
    PORTAL_ENABLED: "true",
    LOCAL_CAPTURE: "true",
    LOCAL_CAPTURE_DIRECTORY: join(temp, "capture"),
    CRON_SECRET: secret(),
    BACKUP_KEY: secret(),
    NODE_EXTRA_CA_CERTS: cert,
    VSGH_TEST_SUBJECT_FILE: join(temp, "subject"),
    PLAYWRIGHT_TEST_BASE_URL: origin,
  });
  await mkdir(env.LOCAL_CAPTURE_DIRECTORY, { mode: 0o700 });
  await writeFile(env.VSGH_TEST_SUBJECT_FILE, "unassigned");
  const issuer = start(
    "node",
    ["scripts/cms/fixture-issuer.mjs", temp],
    { ...base, VSGH_FIXTURE_PORT: issuerPort },
    ["ignore", "pipe", "inherit"],
  );
  services.push(issuer);
  await Promise.race([
    once(issuer.stdout, "data"),
    delay(15000, null, { ref: false }).then(() => {
      throw Error("Issuer unavailable");
    }),
  ]);
  for (const role of [
    "administrator",
    "business",
    "operator",
    "technical",
    "editor",
    "publisher",
    "auditor",
  ])
    await npm("cms:access", "--", "--subject", role, "--role", role, "--apply");
  await service(
    standalone,
    { ...env, HOSTNAME: "127.0.0.1", PORT: appPort },
    origin,
  );
  await run("node", ["--import", "tsx", "scripts/cms/ops-check.ts"]);
  await npm("test:e2e");
  await npm("test:a11y");
  await npm("verify:v2");
  for (const journey of ["editor-browser", "portal-browser", "owner-browser"])
    await cms(journey);
  await npm("verify:release", "--", join(evidence, "before-restore.json"));
  const backup = join(temp, "backup.bin");
  await npm("cms:backup", "--", "backup", backup);
  console.log("Encrypted backup bytes", (await readFile(backup)).length);
  env.DATABASE_URL = db("restore_v2");
  const startTime = Date.now();
  for (const action of ["restore", "verify"])
    await npm("cms:backup", "--", action, backup);
  await npm("verify:release", "--", join(evidence, "restored.json"));
  const readManifest = async (name) =>
    JSON.parse(await readFile(join(evidence, name), "utf8")).sort((a, b) =>
      a.path.localeCompare(b.path),
    );
  assert.deepEqual(
    await readManifest("before-restore.json"),
    await readManifest("restored.json"),
  );
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  try {
    assert(
      (
        await client.query(
          "select 1 from customer_projects where lead is not null",
        )
      ).rowCount,
    );
    assert.equal((await client.query("select 1 from sessions")).rowCount, 0);
    console.log(
      "Local media inventory",
      (
        await client.query(
          "select count(*) assets,sum(length(original)) originals,sum(length(derivative)) derivatives,(select sum(length(bytes)) from media_sizes) sizes from media",
        )
      ).rows[0],
    );
    await client.query(
      "insert into audit_events(actor,action,entity) values('drill','write','synthetic')",
    );
    await client.query(
      "insert into outbox(ticket_id,event_kind,event_key) select id,'TICKET','isolation-drill' from tickets limit 1",
    );
    await npm("enquiries:dispatch");
    assert.equal(
      (
        await client.query(
          "select state from outbox where event_key='isolation-drill'",
        )
      ).rows[0].state,
      "PENDING",
    );
    console.log(
      "PASS isolated recovery, write, no restored sessions, worker held. Restore and checks ms",
      Date.now() - startTime,
    );
  } finally {
    await client.end();
  }
} finally {
  for (const p of services.reverse())
    if (p.exitCode === null && p.signalCode === null) {
      const done = once(p, "exit");
      p.kill();
      await done;
    }
  if (postgres) await postgres.stop();
  await rm(temp, { recursive: true, force: true });
}
