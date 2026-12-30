import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
const origin = process.env.PUBLIC_TEST_ORIGIN || "http://127.0.0.1:4271";
assert.equal(
  origin,
  "http://127.0.0.1:4271",
  "Snapshot POST checks are local only. Use verify:live for production.",
);
const expected = JSON.parse(
  readFileSync(
    new URL("../docs/qa/v2-evidence/local-crawl.json", import.meta.url),
    "utf8",
  ),
).routes.map((r) => r.path);
const canonical = "https://vsghindia.com";
const paths = new Set(expected);
assert.equal(paths.size, 51);
const xml = await (await fetch(origin + "/sitemap.xml")).text();
const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
assert.equal(urls.length, 51);
assert.deepEqual(new Set(urls.map((u) => new URL(u).pathname)), paths);
assert(urls.every((u) => new URL(u).origin === canonical));
let services = 0,
  links = 0;
async function inspect(path) {
  const r = await fetch(origin + path, { redirect: "manual" });
  assert.equal(r.status, 200, path);
  assert.match(r.headers.get("content-security-policy") || "", /nonce-/);
  const dom = new JSDOM(await r.text());
  try {
    const d = dom.window.document;
    assert.equal(d.querySelectorAll("h1").length, 1, path);
    assert.equal(
      new URL(d.querySelector('link[rel="canonical"]').href).href,
      new URL(path, canonical).href,
      path,
    );
    for (const a of d.querySelectorAll("a[href]")) {
      const u = new URL(a.getAttribute("href"), canonical + path);
      if (u.origin === canonical) {
        assert(paths.has(u.pathname), path + " -> " + u.pathname);
        links++;
      }
    }
    if (path === "/")
      assert.match(
        d.querySelector("h1").textContent,
        /Enterprise Networking & IT Infrastructure/,
      );
    if (path === "/contact") {
      assert.equal(d.querySelectorAll("form").length, 0);
      assert.equal(d.querySelectorAll("address").length, 2);
      assert.match(d.body.textContent, /Bangalore - 560094/);
      assert.match(d.body.textContent, /Quarona-13017/);
    }
    if (path === "/business/global-programmes")
      assert(d.querySelector('img[src="/media/partner-logo"]'));
    if (
      path.startsWith("/it-solutions/") &&
      path !== "/it-solutions/network-services"
    ) {
      assert.match(d.querySelector(".net-intro").textContent, /Enquiry only/);
      assert(
        ![...d.querySelectorAll('script[type="application/ld+json"]')].some(
          (s) => /"@type"\s*:\s*"Service"/.test(s.textContent),
        ),
      );
      services++;
    }
  } finally {
    dom.window.close();
  }
}
for (let i = 0; i < expected.length; i += 4)
  await Promise.all(expected.slice(i, i + 4).map(inspect));
assert.equal(services, 9);
const logo = await fetch(origin + "/media/partner-logo");
assert.equal(logo.headers.get("content-type"), "image/webp");
assert.equal(
  Buffer.from(await logo.arrayBuffer()).toString("ascii", 8, 12),
  "WEBP",
);
for (const p of [
  "/admin",
  "/admin/login",
  "/portal",
  "/api/auth/signin",
  "/it-solutions/sd-wan",
  "/it-solutions/cloud-networking",
  "/it-solutions/industrial-networking",
  "/projects",
  "/privacy",
  "/terms",
]) {
  const r = await fetch(origin + p, { redirect: "manual" });
  assert.equal(r.status, 404, p);
}
const response = await fetch(origin + "/api/contact", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: "{}",
});
assert.equal(response.status, 503);
assert.equal((await response.json()).ok, false);
console.log({
  origin,
  pages: paths.size,
  services,
  links,
  partnerLogo: true,
  onlineIntake: false,
  staffAccess: false,
});
