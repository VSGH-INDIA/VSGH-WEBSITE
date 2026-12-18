import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = [
  "/",
  "/business",
  "/business/aerospace-systems-components",
  "/contact",
  "/it-solutions",
  "/it-solutions/enterprise-wireless",
  "/industries/corporate-offices",
  "/admin/login",
];

for (const route of routes) {
  test(`has no automated accessibility violations: ${route}`, async ({
    page,
  }) => {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}
