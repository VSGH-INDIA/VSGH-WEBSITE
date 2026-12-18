import { expect, test } from "@playwright/test";

const publicRoutes = [
  "/",
  "/business",
  "/business/aerospace-systems-components",
  "/business/imports-exports",
  "/business/global-programmes",
  "/contact",
] as const;

for (const route of publicRoutes) {
  test(`public route renders without client errors: ${route}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.ok()).toBe(true);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("h1")).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("Business cards and CTA preserve the three approved landing-page routes", async ({
  page,
}) => {
  await page.goto("/business", { waitUntil: "networkidle" });
  const links = page.locator('main a[href^="/business/"]');
  await expect(links).toHaveCount(3);
  await expect(links.nth(0)).toHaveAttribute(
    "href",
    "/business/aerospace-systems-components",
  );
  await expect(links.nth(1)).toHaveAttribute(
    "href",
    "/business/imports-exports",
  );
  await expect(links.nth(2)).toHaveAttribute(
    "href",
    "/business/global-programmes",
  );
});

test("Global Programmes opens the migrated company profile in a modal", async ({
  page,
}) => {
  await page.goto("/business/global-programmes", { waitUntil: "networkidle" });

  const synthetic = process.env.VSGH_SYNTHETIC_PARTNER === "1";
  const company = synthetic
    ? "Example Test Company"
    : "Karnataka CNC Tech Pvt. Ltd.";
  const email = synthetic ? "contact@example.invalid" : "info@kcnctech.com";
  const profileTrigger = page.getByRole("button", {
    name: "View " + company + " profile",
  });
  await expect(profileTrigger).toBeVisible();
  await profileTrigger.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: company })).toBeVisible();
  await expect(dialog.getByRole("link", { name: email })).toHaveAttribute(
    "href",
    "mailto:" + email,
  );
  await expect(
    dialog.getByRole("link", { name: "Visit official website ↗" }),
  ).toHaveAttribute(
    "href",
    synthetic ? "https://example.invalid/" : "https://www.kcnctech.in/",
  );

  await dialog
    .getByRole("button", { name: "Close " + company + " profile" })
    .click();
  await expect(dialog).toBeHidden();
});

test("unmatched routes return a branded non-indexable 404 experience", async ({
  page,
}) => {
  const response = await page.goto("/route-that-does-not-exist", {
    waitUntil: "networkidle",
  });
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      name: "This page is not part of the public platform.",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return to home" }),
  ).toBeVisible();
});

test("Site menu supports keyboard, dismissal, touch and enquiry links", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const toggle = page.locator('summary[aria-label="Site menu"]');
  await toggle.focus();
  await page.keyboard.press("Enter");
  const division = page.getByRole("link", { name: "IT division", exact: true });
  await expect(division).toBeVisible();
  await division.focus();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(division).toBeHidden();
  if (isMobile) await toggle.tap();
  else await toggle.click();
  await division.click();
  await expect(page).toHaveURL(/\/it-solutions$/);
  await expect(page.locator("header .survey-link")).toBeVisible();
  await page.locator("header .survey-link").click();
  await expect(page.locator('[name="enquiryType"]')).toHaveValue(
    "network-site-survey",
  );
  await expect(
    page.getByRole("navigation", { name: "Footer navigation" }),
  ).toBeVisible();
});
