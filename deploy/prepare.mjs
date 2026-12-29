// Run on the target architecture, in an isolated private release directory.
import assert from "node:assert/strict";
import { cp, mkdir, access, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
assert(Number(process.versions.node.split(".")[0]) >= 24);
assert(["staging", "production", "local"].includes(process.env.VSGH_ENV));
assert(
  !(await readdir(".")).some((f) =>
    /^\.env($|\.(?:production|local|test)(\.|$))/.test(f),
  ),
);
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  VSGH_ENV: process.env.VSGH_ENV,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
};
for (const args of [
  ["ci", "--no-fund", "--no-audit"],
  ["run", "build"],
])
  execFileSync("npm", args, { env, stdio: "inherit" });
const root = ".next/standalone/";
await access(root + "server.js");
for (const folder of ["public", ".next/static"])
  await cp(folder, root + folder, { recursive: true });
await mkdir(root + ".next/cache", { recursive: true });
console.log(
  "Prepared standalone website and worker in the release directory. No services started.",
);
