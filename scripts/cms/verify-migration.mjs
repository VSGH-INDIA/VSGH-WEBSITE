import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const manifest = JSON.parse(readFileSync("package-lock.json", "utf8"));
assert(
  !Object.keys(manifest.packages).some(
    (name) => name.includes("/@sanity/") || name.endsWith("/sanity"),
  ),
  "Active installation contains legacy CMS dependencies.",
);
console.log("Application lockfile has no Sanity packages.");
