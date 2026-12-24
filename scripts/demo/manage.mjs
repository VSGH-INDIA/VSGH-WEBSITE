import { execFileSync } from "node:child_process";
import { connect } from "node:net";
import { join, dirname } from "node:path";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  cpSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { home, origin, pairing, socket, runtime } from "./config.mjs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
process.umask(0o077);
const action = process.argv[2],
  label = "com.vsgh.owner-demo-21",
  domain = "gui/" + process.getuid(),
  job = domain + "/" + label,
  plist = join(home, label + ".plist");
assert(
  process.platform === "darwin" && !process.env.VERCEL && process.getuid(),
  "Only run the owner demo on a local Mac.",
);
assert(["status", "start", "stop", "open"].includes(action));
const root = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(root);
mkdirSync(home, { recursive: true, mode: 0o700 });
const ctl = (...args) =>
  execFileSync("/bin/launchctl", args, { stdio: "pipe" });
const loaded = () => {
  try {
    ctl("print", job);
    return true;
  } catch {
    return false;
  }
};
const control = (cmd) =>
  new Promise((resolve) => {
    const c = connect(socket, () => c.write(cmd));
    c.setTimeout(1500, () => c.destroy());
    c.once("data", (data) => {
      resolve(data.toString());
      c.destroy();
    });
    c.once("error", () => resolve(""));
    c.once("close", () => resolve(""));
  });
const status = await control("status");
if (action === "stop") {
  if (!loaded() && !status) {
    console.log("Already stopped. Your local records are preserved.");
    process.exit(0);
  }
  assert.equal(
    await control("stop"),
    "stopping",
    "Demo is starting or unavailable. Check demo:status.",
  );
  for (let i = 0; i < 100 && existsSync(socket); i++) await delay(200);
  assert(!existsSync(socket), "Shutdown pending. Check demo:status.");
  if (loaded()) ctl("bootout", job);
  console.log(
    "Stopped the demo, worker, test issuer and PostgreSQL. Your records are preserved.",
  );
  process.exit(0);
}
if (action === "status") {
  console.log(
    status ||
      (loaded()
        ? "Starting or stopped after an error. Check the private service log."
        : "Stopped"),
  );
  process.exit(0);
}
if (!status) {
  assert(action === "start", "Run npm run demo:start first.");
  assert(
    !readdirSync(".").some((f) =>
      /^\.env($|\.(local|production|test)(\.|$))/.test(f),
    ),
    "Move local environment files out of the checkout before starting a demo.",
  );
  const node = process.execPath,
    env = {
      HOME: process.env.HOME,
      PATH:
        dirname(node) +
        ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
      NEXT_TELEMETRY_DISABLED: "1",
      TMPDIR: process.env.TMPDIR,
    };
  const npm = (cwd, ...args) =>
    execFileSync("npm", args, { cwd, env, stdio: "inherit" });
  if (!existsSync("node_modules/.bin/next"))
    npm(root, "ci", "--no-audit", "--no-fund");
  mkdirSync(runtime, { recursive: true });
  const lock = readFileSync("scripts/verification/package-lock.json", "utf8");
  if (
    !existsSync(join(runtime, "node_modules/embedded-postgres")) ||
    !existsSync(join(runtime, "installed.lock")) ||
    readFileSync(join(runtime, "installed.lock"), "utf8") !== lock
  ) {
    cpSync("scripts/verification", runtime, { recursive: true });
    npm(runtime, "ci", "--no-audit", "--no-fund");
    writeFileSync(join(runtime, "installed.lock"), lock);
  }
  npm(root, "run", "build");
  const app = join(home, "app");
  rmSync(app, { recursive: true, force: true });
  for (const [path, dest] of [
    [".next/standalone", app],
    ["public", join(app, "public")],
    [".next/static", join(app, ".next/static")],
  ])
    cpSync(path, dest, { recursive: true, verbatimSymlinks: true });
  const esc = (s) =>
    s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const log = join(home, "demo.log");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>
 <key>Label</key><string>${label}</string><key>RunAtLoad</key><true/>
 <key>ProgramArguments</key><array><string>${esc(node)}</string><string>${esc(join(root, "scripts/demo/server.mjs"))}</string></array>
 <key>WorkingDirectory</key><string>${esc(root)}</string>
 <key>EnvironmentVariables</key><dict>${Object.entries(env)
   .map(([k, v]) => "<key>" + k + "</key><string>" + esc(v) + "</string>")
   .join("")}</dict>
 <key>StandardOutPath</key><string>${esc(log)}</string><key>StandardErrorPath</key><string>${esc(log)}</string></dict></plist>`;
  writeFileSync(plist, xml);
  if (loaded()) ctl("bootout", job);
  ctl("bootstrap", domain, plist);
  for (let n = 0; n < 240; n++) {
    if ((await control("status")).startsWith("Ready")) break;
    await delay(500);
  }
}
const result = await control("status");
assert(
  result.startsWith("Ready"),
  "Demo not ready. See " + join(home, "demo.log"),
);
console.log(
  result,
  "\nLogin " +
    origin +
    "/admin/login\nGuide " +
    origin +
    "/demo\nInbox " +
    origin +
    "/demo/inbox\nStop with npm run demo:stop",
);
if (!process.argv.includes("--no-open"))
  execFileSync("/usr/bin/open", [pairing]);
