// GET requests only. Never forward deployment protection credentials across a redirect.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";
const target = process.argv[2];
assert(["live", "staging"].includes(target));
const live = "https://vsghindia.com",
  staging = target === "staging",
  origin = staging ? process.env.STAGING_ORIGIN : live;
const headers = {};
const privateStage =
  staging &&
  /^https:\/\/[a-z0-9.-]+$/.test(origin) &&
  !origin.endsWith("vsghindia.com") &&
  process.env.STAGING_ACCESS_TOKEN?.length >= 32;
if (staging) {
  assert(
    privateStage ||
      (/^https:\/\/[a-z0-9.-]+\.vercel\.app$/.test(origin) &&
        process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
    "Supply the protected project preview origin and scoped automation credential",
  );
  const anonymous = await fetch(origin, { redirect: "manual" });
  // Vercel redirects browser clients to SSO. Inspect the destination without
  // following it or forwarding any deployment credentials.
  const location = new URL(anonymous.headers.get("location") || "/", origin);
  const vercelSSO =
    origin.endsWith(".vercel.app") &&
    [302, 307].includes(anonymous.status) &&
    location.origin === "https://vercel.com" &&
    location.pathname === "/sso-api";
  assert(
    [401, 403].includes(anonymous.status) ||
      vercelSSO ||
      (privateStage && anonymous.status === 307 && location.origin === origin),
    "Expected deployment protection",
  );
  if (privateStage) headers["x-vsgh-stage"] = process.env.STAGING_ACCESS_TOKEN;
  else
    headers["x-vercel-protection-bypass"] =
      process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
}
async function get(path) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  const res = await fetch(url, {
    redirect: "manual",
    headers,
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 200) {
    assert(res.headers.has("content-security-policy"), path);
    if (staging) assert.match(res.headers.get("x-robots-tag") ?? "", /noindex/);
  }
  return res;
}
const xml = await get("/sitemap.xml");
assert.equal(xml.status, 200);
const paths = new Set(
  [...(await xml.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
    const u = new URL(m[1]);
    assert.equal(u.origin, live);
    return u.pathname;
  }),
);
const baseline = JSON.parse(
  await readFile("docs/qa/v2-evidence/local-crawl.json", "utf8"),
).routes;
for (const r of baseline) assert(paths.has(r.path), r.path);
let forms = false;
for (const path of paths) {
  const res = await get(path);
  assert.equal(res.status, 200, path);
  assert.match(res.headers.get("content-security-policy"), /nonce-/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  const dom = new JSDOM(await res.text());
  try {
    const d = dom.window.document;
    assert.equal(d.querySelectorAll("h1").length, 1, path);
    assert.equal(
      d.querySelector('link[rel="canonical"]')?.href,
      new URL(path, live).href,
      path,
    );
    if (path === "/contact") {
      forms = !!d.querySelector('form [name="enquiryType"]');
      assert.equal(d.querySelectorAll("address").length, 2);
    }
  } finally {
    dom.window.close();
  }
}
const admin = await get("/admin");
const snapshot = admin.status === 404;
if (snapshot) {
  assert(!staging && !forms);
  assert.equal((await get("/portal")).status, 404);
} else {
  assert([303, 307].includes(admin.status));
  assert.match(admin.headers.get("cache-control") ?? "", /no-store/);
  assert.equal((await get("/admin/login")).status, 200);
}
if (staging) assert(forms, "Intake not active on staging");
console.log(
  "PASS",
  target,
  "GET only",
  paths.size,
  "canonical pages. Admin closed:",
  snapshot,
  "Enquiry form visible:",
  forms,
);
