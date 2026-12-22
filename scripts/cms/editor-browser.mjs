import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
(async () => {
  const browser = await chromium.launch();
  const root = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://127.0.0.1:4186",
    contexts = {};
  if (
    !["127.0.0.1", "localhost"].includes(new URL(root).hostname) ||
    !process.env.VSGH_TEST_SUBJECT_FILE
  )
    throw Error(
      "Configure a loopback preview and an isolated test issuer subject file",
    );
  try {
    for (const role of [
      "no-mfa",
      "editor",
      "technical",
      "business",
      "publisher",
      "operator",
    ]) {
      fs.writeFileSync(process.env.VSGH_TEST_SUBJECT_FILE, role);
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true }),
        p = await ctx.newPage();
      contexts[role] = p;
      p.setDefaultTimeout(30000);
      await p.goto(root + "/admin/login");
      await p
        .getByRole("link", { name: "Continue with company sign-in" })
        .click();
      await p.waitForURL((url) => url.pathname === "/api/auth/signin");
      await p.getByRole("button").first().click();
      await p.waitForURL(
        (u) =>
          role === "no-mfa"
            ? u.pathname.startsWith("/api/auth/error")
            : u.pathname === "/admin",
        { timeout: 30000 },
      );
      console.log(role, "sign-in finished at", new URL(p.url()).pathname);
      if (role === "no-mfa") {
        assert(!p.url().includes("/admin/dashboard"));
        assert(
          !(await p
            .getByRole("link", { name: "Website", exact: true })
            .count()),
        );
        continue;
      }
      await p.goto(root + "/admin");
      await p
        .getByRole("heading", { name: "Website administration" })
        .waitFor();
    }
    const h = await browser.newPage();
    await h.goto(root);
    const original = await h.locator("h1").textContent();
    const path = root + "/admin/edit?path=%2F";
    const editor = contexts.editor;
    await editor.goto(path);
    await editor.getByLabel("Title", { exact: true }).first().waitFor();
    const audit = await new AxeBuilder({ page: editor }).analyze();
    assert.deepEqual(
      audit.violations.map((v) => v.id),
      [],
    );
    const baseline = (
      await editor.getByText(/· Draft \d+ · Published \d+/).textContent()
    ).match(/Published (\d+)/)[1];
    const title = editor.getByLabel("Title", { exact: true }).first();
    await title.fill(original + " · editorial check");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await editor.waitForFunction(() =>
      document.body.innerText.includes("· DRAFT ·"),
    );
    await h.reload();
    assert.equal(await h.locator("h1").textContent(), original);
    await editor.getByRole("button", { name: "Preview this revision" }).click();
    await editor
      .getByRole("heading", {
        name: original + " · editorial check",
        exact: true,
      })
      .waitFor();
    const previewUrl = editor.url();
    await editor.getByRole("link", { name: "Mobile", exact: true }).click();
    await editor
      .frameLocator("iframe")
      .getByRole("heading", {
        name: original + " · editorial check",
        exact: true,
      })
      .waitFor();
    await editor.getByRole("link", { name: "Full width", exact: true }).click();
    await h.goto(previewUrl);
    assert(
      !(await h
        .getByRole("heading", {
          name: original + " · editorial check",
          exact: true,
        })
        .count()),
    );
    await editor.getByRole("button", { name: "Exit preview" }).click();
    await editor.goto(path);
    await editor.getByRole("button", { name: "Submit", exact: true }).click();
    await editor.waitForFunction(() =>
      document.body.innerText.includes("· IN_REVIEW ·"),
    );
    const version = (
      await editor.getByText(/· Draft \d+ · Published/).textContent()
    ).match(/Draft (\d+)/)[1];
    for (const role of ["technical", "business"]) {
      const p = contexts[role];
      await p.goto(path);
      await p
        .getByRole("button", { name: "Approve " + role + " review" })
        .click();
      await p
        .getByText(
          new RegExp("Revision " + version + " · " + role + " · Approved"),
        )
        .waitFor();
    }
    const pub = contexts.publisher;
    await pub.goto(path);
    await pub.getByLabel("Confirm public change").check();
    await pub.getByRole("button", { name: "Publish", exact: true }).click();
    await pub.waitForFunction(() =>
      document.body.innerText.includes("· PUBLISHED ·"),
    );
    await h.goto(root);
    assert.equal(
      await h.locator("h1").textContent(),
      original + " · editorial check",
    );
    await pub.screenshot({
      path:
        (process.env.VSGH_EVIDENCE ?? "docs/qa/v2-evidence") +
        "/cms-published.jpg",
      quality: 80,
    });
    await pub.getByLabel("Prior revision").selectOption(baseline);
    await pub.getByLabel("Confirm public change").check();
    await pub.getByRole("button", { name: "Rollback", exact: true }).click();
    await pub.waitForFunction(
      (n) => document.body.innerText.includes("Published " + n),
      baseline,
    );
    await h.reload();
    assert.equal(await h.locator("h1").textContent(), original);
    await editor.goto(root + "/admin/enquiries");
    assert(
      !(await editor
        .getByRole("heading", { name: "Enquiries", exact: true })
        .count()),
    );
    const op = contexts.operator;
    await op.goto(root + "/admin/enquiries");
    await op.getByRole("heading", { name: "Enquiries", exact: true }).waitFor();
    assert.equal(
      (
        await op.request.post(root + "/admin/export", {
          headers: { origin: root },
        })
      ).status(),
      200,
    );
    assert.equal(
      (
        await editor.request.post(root + "/admin/export", {
          headers: { origin: root },
        })
      ).status(),
      403,
    );
    const filename = "acceptance-" + Date.now() + ".png";
    const icon = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: "#" + randomBytes(3).toString("hex"),
      },
    })
      .png()
      .toBuffer();
    await editor.goto(root + "/admin/media");
    await editor
      .getByLabel("Image (850 KB maximum)")
      .setInputFiles({ name: filename, mimeType: "image/png", buffer: icon });
    await editor
      .getByLabel("Rights and source")
      .fill("Generated for local verification");
    await editor
      .getByLabel("Alternative text")
      .fill("Single-colour test image");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    const uploaded = editor.locator("article").filter({ hasText: filename });
    const privatePath = await uploaded
      .getByRole("link", { name: "Review image derivative" })
      .getAttribute("href");
    const imagePath = "/media/" + privatePath.split("/").at(-1);
    assert.equal((await h.request.get(root + imagePath)).status(), 404);
    assert.equal((await h.request.get(root + privatePath)).status(), 403);
    await pub.goto(root + "/admin/media");
    const media = pub.locator("article").filter({ hasText: filename });
    await media.getByRole("button", { name: "Save" }).click();
    await media.getByRole("link", { name: "View approved image" }).waitFor();
    const response = await h.request.get(root + imagePath);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["content-type"], "image/webp");
    await media.getByLabel("Media action").selectOption("archive-media");
    await media.getByRole("button", { name: "Save" }).click();
    await media.getByText(/ARCHIVED/).waitFor();
    assert.equal((await h.request.get(root + imagePath)).status(), 404);
    console.log(
      "Private export roles and media quarantine, approval, public derivative and withdrawal passed.",
    );
    await editor.goto(root + "/api/auth/signout");
    await editor.getByRole("button").first().click();
    await editor.goto(root + "/admin");
    await editor.waitForURL((u) => u.pathname === "/admin/login");
    console.log(
      "Browser session, MFA-claim gate, preview scope, publish, rollback and role boundaries passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
