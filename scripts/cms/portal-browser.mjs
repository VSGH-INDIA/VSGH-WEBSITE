import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const root = process.env.PLAYWRIGHT_TEST_BASE_URL;
const url = new URL(process.env.DATABASE_URL);
const issuer = process.env.OIDC_ISSUER;
const subjectFile = process.env.VSGH_TEST_SUBJECT_FILE;
if (
  new URL(root).hostname !== "127.0.0.1" ||
  url.hostname !== "127.0.0.1" ||
  !url.pathname.endsWith("_v2") ||
  new URL(issuer).hostname !== "localhost" ||
  !subjectFile
)
  throw Error("Use a local fixture database and local OIDC simulator");
const db = new pg.Client({ connectionString: url.href });
await db.connect();
const browser = await chromium.launch();
const tenant = randomUUID();
const other = randomUUID();
async function signIn(subject) {
  writeFileSync(subjectFile, subject);
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(root + "/portal");
  await page.getByRole("link", { name: "Sign in to your account" }).click();
  await page.waitForURL((u) => u.pathname === "/api/auth/signin");
  await page.getByRole("button").first().click();
  await page.waitForURL((u) => u.pathname === "/portal");
  return page;
}
try {
  await db.query(
    "INSERT INTO tenants(id,name) VALUES($1,'Fixture A'),($2,'Fixture B')",
    [tenant, other],
  );
  await db.query(
    "INSERT INTO memberships(issuer,subject,tenant_id,manager) VALUES($1,'operator',$2,true),($1,'business',$3,false)",
    [issuer, tenant, other],
  );
  const manager = await signIn("operator");
  const outsider = await signIn("business");
  await manager.goto(root + "/portal?tenant=" + tenant);
  await manager
    .getByRole("heading", { name: "Fixture A", exact: true })
    .waitFor();
  await manager.getByLabel("Subject", { exact: true }).fill("Fixture request");
  await manager
    .getByLabel("Description", { exact: true })
    .fill("Check the wiring schedule");
  await manager.getByRole("button", { name: "Open ticket" }).click();
  await manager.getByText("Fixture request · OPEN").waitFor();
  await manager.getByLabel("Reply").fill("Handover reviewed");
  await manager.getByRole("button", { name: "Send message" }).click();
  await manager.getByText(/· Handover reviewed/).waitFor();
  await manager
    .getByRole("combobox", { name: "Status" })
    .selectOption("CLOSED");
  await manager.getByRole("button", { name: "Update ticket" }).click();
  await manager.getByText("Fixture request · CLOSED").waitFor();
  await manager.getByLabel("Title", { exact: true }).fill("Fixture project");
  await manager.getByLabel("Summary").fill("Handover for acceptance testing");
  await manager.getByRole("button", { name: "Add project" }).click();
  await manager.getByLabel(/Handover note/).setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Fixture note"),
  });
  await manager.getByRole("button", { name: "Save handover document" }).click();
  const href = await manager
    .getByRole("link", { name: "sample.txt" })
    .getAttribute("href");
  const note = await manager.request.get(root + href);
  assert.equal(await note.text(), "Fixture note");
  assert.match(note.headers()["cache-control"], /no-store/);
  assert.equal((await outsider.request.get(root + href)).status(), 404);
  await outsider.goto(root + "/portal?tenant=" + tenant);
  assert(
    !(await outsider.locator("body").innerText()).includes("Fixture request"),
  );
  await manager.getByLabel("Service tier").fill("Test tier");
  for (const [key, offset] of [
    ["starts", -7],
    ["ends", 25],
    ["renewal", 15],
  ])
    await manager
      .locator('[name="' + key + '"]')
      .fill(
        new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10),
      );
  await manager.getByRole("button", { name: "Add agreement" }).click();
  await manager.getByText(/Due within 30 days/).waitFor();
  await manager.getByLabel("Visit record").fill("Review completed");
  await manager.getByRole("button", { name: "Record visit" }).click();
  await manager.getByText(/· Review completed/).waitFor();
  for (const width of [390, 1440]) {
    await manager.setViewportSize({ width, height: 900 });
    assert(
      await manager.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const audit = await new AxeBuilder({ page: manager }).analyze();
    assert.deepEqual(
      audit.violations.map((v) => v.id),
      [],
    );
  }
  console.log(
    "PASS ticket lifecycle, messages, tenant-private handover, renewal, visit, responsive layout and portal axe.",
  );
} finally {
  await db.query("DELETE FROM memberships WHERE tenant_id IN ($1,$2)", [
    tenant,
    other,
  ]);
  await db.end();
  await browser.close();
}
