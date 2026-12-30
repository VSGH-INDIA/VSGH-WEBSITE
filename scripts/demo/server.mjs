import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { execFileSync, spawn } from "node:child_process";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import pg from "pg";
import {
  port,
  home,
  issuer,
  origin,
  runtime,
  socket,
  pairing,
} from "./config.mjs";
import { serve } from "./web.mjs";
process.umask(0o077);
assert(
  process.platform === "darwin" &&
    !process.env.VERCEL &&
    !process.env.DATABASE_URL,
);
const require = createRequire(join(runtime, "package.json"));
const lib = (name) => import(pathToFileURL(require.resolve(name)));
const { default: Postgres } = await lib("embedded-postgres");
const { OAuth2Server, Events } = await lib("oauth2-mock-server");
const secret = () => randomBytes(32).toString("hex");
const key = join(home, "key.pem"),
  cert = join(home, "cert.pem"),
  pass = join(home, "db-key"),
  pgdir = join(home, "pg");
const base = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  NEXT_TELEMETRY_DISABLED: "1",
};
const child = (file, args, env = base) =>
  execFileSync(file, args, { env, stdio: ["ignore", "inherit", "inherit"] });
if (!existsSync(pass)) writeFileSync(pass, secret(), { flag: "wx" });
const password = readFileSync(pass, "utf8"),
  dbPort = 54229 + (port - 4220);
const db = new Postgres({
  port: dbPort,
  user: "postgres",
  password,
  databaseDir: pgdir,
  persistent: true,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1", "-k", home],
  onLog: () => {},
  onError: () => {},
});
const capture = join(home, "capture"),
  access = secret();
const env = {
  ...base,
  VSGH_ENV: "local",
  DATABASE_URL:
    "postgres://postgres:" +
    password +
    "@127.0.0.1:" +
    dbPort +
    "/owner22_demo_v2",
  AUTH_URL: origin,
  MAIL_TEST_RECIPIENT: "capture@example.invalid",
  AUTH_SECRET: secret(),
  OIDC_CLIENT_ID: "local-vsgh-" + port,
  VSGH_WORKSPACES: "true",
  VSGH_REHEARSAL: process.env.VSGH_REHEARSAL,
  VSGH_FIXTURE_DIR: process.env.VSGH_FIXTURE_DIR,
  OIDC_CLIENT_SECRET: secret(),
  OIDC_ISSUER: issuer,
  NODE_EXTRA_CA_CERTS: cert,
  CRON_SECRET: secret(),
  VSGH_SYNTHETIC_PARTNER: "1",
  LOCAL_CAPTURE: "true",
  LOCAL_CAPTURE_DIRECTORY: capture,
  PORTAL_ENABLED: "true",
  INTAKE_ENABLED: "true",
  VSGH_OWNER_DEMO: "1",
};
const children = [];
let provider,
  web,
  control,
  started = false,
  closing = false;
const stop = async (code = 0) => {
  if (closing) return;
  closing = true;
  if (web) {
    web.close();
    web.closeAllConnections();
  }
  await Promise.all(
    children.map(async (p) => {
      if (p.exitCode === null && p.signalCode === null) {
        const done = once(p, "exit");
        p.kill("SIGTERM");
        await Promise.race([done, delay(4000)]);
        if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL");
      }
    }),
  );
  if (provider?.listening) await provider.stop();
  if (started) await db.stop();
  rmSync(pairing, { force: true });
  if (control) control.close();
  console.log("Stopped local services");
  process.exit(code);
};
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
function service(args, vars) {
  const p = spawn(process.execPath, args, {
    env: vars,
    stdio: ["ignore", "inherit", "inherit"],
  });
  children.push(p);
  p.on("exit", () => {
    if (!closing) {
      console.error("Demo component exited");
      void stop(1);
    }
  });
}
async function main() {
  console.log("Starting local owner demo", new Date().toISOString());
  mkdirSync(capture, { recursive: true });
  if (!existsSync(join(pgdir, "PG_VERSION"))) await db.initialise();
  await db.start();
  started = true;
  const client = new pg.Client({
    connectionString: env.DATABASE_URL.replace(/owner22_demo_v2$/, "postgres"),
  });
  await client.connect();
  assert.equal(
    (await client.query("show data_directory")).rows[0].data_directory,
    pgdir,
  );
  if (
    !(
      await client.query(
        "select 1 from pg_database where datname='owner22_demo_v2'",
      )
    ).rowCount
  )
    await db.createDatabase("owner22_demo_v2");
  await client.end();
  const ts = (script, ...args) =>
    child(
      process.execPath,
      ["--import", "tsx", "scripts/" + script + ".ts", ...args],
      env,
    );
  ts("cms/migrate");
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  if (
    !(await pool.query("select 1 from operations where key='demo-seed'"))
      .rowCount
  ) {
    ts("cms/seed", "--apply", "--local-fixture");
    const fixture = join(home, "synthetic.tar.gz");
    if (!existsSync(fixture))
      child("python3", ["scripts/cms/fixture-partner.py", fixture]);
    ts("cms/import", fixture, "--apply");
    ts("demo/seed");
  }
  ts("demo/mail");
  await pool.query("delete from sessions");
  await pool.end();
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "365",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ],
    { env: base, stdio: "ignore" },
  );
  provider = new OAuth2Server(key, cert);
  provider.issuer.url = issuer;
  await provider.issuer.keys.generate("RS256");
  web = await serve({ provider, Events, access, env });
  await provider.start(port + 2, "127.0.0.1");
  assert.equal(provider.issuer.url, issuer);
  service([join(home, "app", "server.js")], {
    ...env,
    HOSTNAME: "127.0.0.1",
    PORT: String(port + 1),
  });
  service(["--import", "tsx", "scripts/cms/dispatch.ts", "--watch"], env);
  for (let i = 0; i < 120; i++) {
    const r = await fetch(origin + "/admin/login", {
      signal: AbortSignal.timeout(1500),
    }).catch(() => null);
    if (r?.ok && (await r.text()).includes("Staff sign-in")) break;
    assert(i < 119, "Website failed to start");
    await delay(250);
  }
  writeFileSync(
    pairing,
    `<!doctype html><meta charset=utf-8><meta name="referrer" content="no-referrer"><title>Open VSGH on this Mac</title><form action="${origin}/demo/pair" method="post"><input type="hidden" name="key" value="${access}"><button>Open private demo</button></form><script>document.forms[0].submit()</script>`,
    { mode: 0o600 },
  );
  rmSync(socket, { force: true });
  control = createServer((c) =>
    c.once("data", (data) => {
      if (data.toString() === "stop") {
        c.end("stopping");
        void stop();
      } else c.end("Ready · " + origin);
    }),
  );
  control.listen(socket);
  console.log("Owner demo ready", origin);
}
main().catch(async (e) => {
  console.error(e.stack?.replaceAll(password, "[redacted]"));
  await stop(1);
});
