import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
const local = process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://127.0.0.1:4186";
const browser = await chromium.launch(),
  results = [];
try {
  for (const origin of ["https://vsghindia.com", local])
    for (const width of [390, 1440])
      for (let sample = 1; sample <= 3; sample++) {
        const context = await browser.newContext({
          viewport: { width, height: width === 390 ? 844 : 900 },
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        await page.addInitScript(() => {
          window.metrics = { lcp: null, cls: 0 };
          new PerformanceObserver((list) => {
            for (const e of list.getEntries())
              window.metrics.lcp = Math.round(e.startTime);
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const e of list.getEntries())
              if (!e.hadRecentInput) window.metrics.cls += e.value;
          }).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto(origin, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        const metrics = await page.evaluate(() => ({
          ...window.metrics,
          jsBytes: performance
            .getEntriesByType("resource")
            .filter(
              (e) => e.name.includes("/chunks/") && e.name.includes(".js"),
            )
            .reduce((n, e) => n + e.transferSize, 0),
        }));
        results.push({ origin, width, sample, ...metrics });
        await context.close();
      }
  await writeFile(
    "docs/qa/v2-evidence/performance.json",
    JSON.stringify(
      {
        method:
          "Chromium cold context, no throttling, 3 samples per viewport. LCP in ms. Local and hosted origins differ. No field INP.",
        results,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
