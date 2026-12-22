import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const origin = process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://127.0.0.1:4186";
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw Error("Run the fixture crawl against localhost");
const evidence = process.env.VSGH_EVIDENCE ?? "docs/qa/v2-evidence",
  browser = await chromium.launch();
const result = {
  routes: [],
  viewports: [],
  externalRequests: [],
  links: [],
  responsivePages: [],
};
try {
  const page = await browser.newPage(),
    hosts = new Set();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname && url.hostname !== new URL(origin).hostname)
      hosts.add(url.hostname);
  });
  const xml = await (await page.request.get(origin + "/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  const baseline = JSON.parse(
    await fs.readFile("docs/qa/v2-evidence/production-baseline.json", "utf8"),
  );
  for (const r of baseline) assert(paths.includes(r.path), r.path);
  const destinations = new Set();
  for (const path of paths) {
    const response = await page.goto(origin + path);
    const canonical = await page
      .locator("link[rel=canonical]")
      .first()
      .getAttribute("href");
    assert.equal(response.status(), 200, path);
    assert.equal(new URL(canonical).pathname, path);
    assert.equal(await page.locator("main h1").count(), 1, path);
    result.routes.push({ path, status: response.status(), canonical });
    for (const href of await page
      .locator("a[href]")
      .evaluateAll((links) => links.map((a) => a.href))) {
      const u = new URL(href, origin);
      if (u.origin === origin) destinations.add(u.pathname);
    }
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        path + " overflow at " + width,
      );
      if (process.env.VSGH_SCREENSHOT_DIRECTORY) {
        await fs.mkdir(process.env.VSGH_SCREENSHOT_DIRECTORY, {
          recursive: true,
        });
        await page.screenshot({
          path:
            process.env.VSGH_SCREENSHOT_DIRECTORY +
            "/" +
            (path.replaceAll("/", "_") || "root") +
            "-" +
            width +
            ".jpg",
          quality: 55,
        });
      }
      result.responsivePages.push({ path, width });
    }
  }
  for (const path of [...destinations].sort()) {
    const response = await page.request.get(origin + path);
    assert(
      response.ok(),
      "Broken internal link " + path + " (" + response.status() + ")",
    );
    result.links.push({ path, status: response.status() });
  }
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin);
    await page.locator("h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const box = await page.locator(".net-actions").boundingBox();
    assert(box && box.y + box.height < height, "CTAs below fold at " + width);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.equal(
      await page.locator("#network-solutions .net-cards a").count(),
      8,
    );
    result.viewports.push({
      width,
      height,
      ctaBottom: Math.ceil(box.y + box.height),
    });
    if ([390, 1440].includes(width))
      await page.screenshot({
        path: evidence + "/network-" + width + ".jpg",
        quality: 83,
      });
  }
  await page.locator("#network-solutions").screenshot({
    path: evidence + "/service-grid.jpg",
    type: "jpeg",
    quality: 80,
  });
  for (const path of [
    "/it-solutions/sd-wan",
    "/it-solutions/cloud-networking",
    "/projects",
    "/it-solutions/unknown",
  ])
    assert.equal((await page.request.get(origin + path)).status(), 404, path);
  for (const type of [
    "network-site-survey",
    "network-rfq",
    "technical-support",
    "global-partnership-programme",
  ]) {
    await page.goto(origin + "/contact?enquiry=" + type);
    await page.waitForFunction(
      (t) => document.querySelector('[name="enquiryType"]')?.value === t,
      type,
    );
  }
  const samples = [];
  for (const width of [390, 1440])
    for (let i = 0; i < 3; i++) {
      const fresh = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await fresh.addInitScript(() => {
        window.sample = { lcp: 0, cls: 0 };
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            window.sample.lcp = Math.round(e.startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            if (!e.hadRecentInput) window.sample.cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await fresh.goto(origin + "/");
      await fresh.waitForTimeout(750);
      const sample = await fresh.evaluate(() => window.sample);
      samples.push({ width, ...sample });
      await fresh.close();
    }
  console.log("Cold loopback Chromium LCP ms and CLS", JSON.stringify(samples));
  result.externalRequests = [...hosts];
  assert(!result.externalRequests.some((h) => h.includes("sanity")));
  await fs.writeFile(
    evidence + "/local-crawl.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(
    result.routes.length,
    "routes verified;",
    result.viewports.length,
    "viewports verified.",
  );
} finally {
  await browser.close();
}
