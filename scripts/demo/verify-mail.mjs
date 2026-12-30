import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { pairing, origin, home } from "./config.mjs";
import { strict as assert } from "node:assert";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch(),
  evidence = process.env.VSGH_EVIDENCE || join(home, "checks");
await mkdir(evidence, { recursive: true });
const go = (p, path) =>
  p.goto(origin + path, { waitUntil: "domcontentloaded" });
const role = (p, name, r = "link") =>
  p.getByRole(r, { name, exact: true }).first();
const click = (p, name, r) => role(p, name, r).click();
const sign = async (id, mail = false) => {
  const p = await (
    await browser.newContext({ viewport: { width: 1440, height: 960 } })
  ).newPage();
  p.setDefaultTimeout(12500);
  await p.goto(pathToFileURL(pairing).href).catch(() => {});
  await p.waitForURL(origin + "/admin/login");
  if (mail) await go(p, "/mail/login");
  await click(p, mail ? "Sign in to Mail" : "Continue with company sign-in");
  await p.getByRole("button").first().click();
  await p.locator('button[value="' + id + '"]').click();
  await p.waitForURL(origin + (mail ? "/mail" : "/admin"));
  return p;
};
async function first() {
  const p = await sign("administrator");
  await click(p, "Open Mail");
  await p
    .locator(".letter")
    .filter({ hasText: "Wireless coverage for the warehouse" })
    .click();
  const detail = p.url();
  await click(p, "Reply");
  await p
    .locator("[name=body]")
    .fill("We can survey the two floors on Thursday. · Local demo");
  await click(p, "Send", "button");
  await p.getByText("Message captured on this Mac").waitFor();
  await p.goto(detail);
  await click(p, "Open enquiry");
  const f = p.locator("form:has(input[value=lead])").first();
  const opt = f
    .locator("select[name=employee] option")
    .filter({ hasText: "Ananya" });
  await f
    .locator("[name=employee]")
    .selectOption(await opt.getAttribute("value"));
  await f.locator("[name=status]").selectOption("ASSIGNED");
  await f
    .locator("[name=note]")
    .fill("Schedule the Thursday survey with Ananya.");
  await f
    .locator("[name=follow_up]")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await f.getByRole("button").last().click();
  await p.locator("output").filter({ hasText: /Saved/ }).first().waitFor();
  console.log("PASS owner CMS → Sales → reply → enquiry → assignment");
  const s = await sign("sales", true);
  await s.locator(".letter").first().waitFor();
  await go(s, "/admin");
  await s.waitForURL(origin + "/admin/login");
  assert.equal(new URL(s.url()).pathname, "/admin/login");
  await go(s, "/mail/inbox?box=careers");
  await s.locator("h1").first().waitFor();
  assert.equal(await s.locator(".letter").count(), 0);
  console.log("PASS Sales only, no CMS or HR");
}
async function visual() {
  const p = await sign("administrator");
  const { default: Axe } = await import("@axe-core/playwright");
  const violations = [];
  for (const [slug, path] of Object.entries({
    dashboard: "/admin",
    inbox: "/mail",
    compose: "/mail/compose",
    access: "/mail/admin",
    signup: "/mail/signup",
    editor: "/admin/edit?path=%2F",
  })) {
    await go(p, path);
    await p.locator("h1").first().waitFor();
    if (slug === "inbox") {
      await p
        .locator(".letter")
        .filter({ hasText: "Wireless coverage for the warehouse" })
        .click();
      await p.locator(".reader").waitFor();
    }
    for (const width of [1440, 1280, 1024, 720, 390, 360, 320]) {
      await p.setViewportSize({ width, height: width === 720 ? 480 : 960 });
      await p.evaluate(() => document.fonts.ready);
      const actual = await p.evaluate(
        () => document.documentElement.scrollWidth,
      );
      if (actual > width + 1) violations.push([slug, width, actual]);
      if ([1440, 1024, 390].includes(width))
        await p.screenshot({
          path: join(evidence, slug + "-" + width + ".jpg"),
        });
      if (width === 1440 || width === 390) {
        const results = await new Axe({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        for (const r of results.violations)
          violations.push([
            slug,
            width,
            r.id,
            r.nodes[0].target,
            r.nodes[0].failureSummary.slice(0, 145),
          ]);
      }
    }
    await p.setViewportSize({ width: 1440, height: 960 });
  }
  console.log("V22-02 layout and axe", JSON.stringify(violations));
  assert.deepEqual(violations, []);
}
async function matrix() {
  for (const owner of ["administrator", "second", "third"]) {
    const p = await sign(owner);
    await role(p, "Open Mail").waitFor();
    for (const box of [
      "info",
      "sales",
      "engineering",
      "careers",
      "nayak",
      "dispatch",
    ]) {
      await go(p, "/mail/inbox?box=" + box);
      await p.locator(".letter").first().waitFor();
      await p.locator(".letter").first().click();
      await p.locator(".reader").waitFor();
      const flag = p.locator("button[value=Flag]");
      const was = await flag.innerText();
      await flag.click();
      await p
        .getByRole("button", {
          name: was === "Star" ? "Unstar" : "Star",
          exact: true,
        })
        .waitFor();
      await click(p, "Reply");
      assert.equal(await p.locator("select[name=box]").inputValue(), box);
      const marker = "V22-08 " + owner + " " + box;
      await p.locator("[name=body]").fill(marker);
      await click(p, "Send", "button");
      await p.getByText("Message captured on this Mac").waitFor();
      const letter = p.locator(".letter").filter({ hasText: marker }).first();
      await letter.click();
      assert(
        (await p.locator(".reader .message").first().innerText()).includes(
          box + "@vsghindia.com",
        ),
      );
      await go(p, "/demo/inbox");
      const delivery = p.locator("article").filter({ hasText: marker }).first();
      assert((await delivery.innerText()).includes(box + "@vsghindia.com → "));
      console.log("V22-08 PASS", owner, box, "read manage Send As local");
    }
    await p.context().close();
  }
}
async function onboarding(mail) {
  const area = mail ? "mail" : "admin",
    user = mail ? "applicant" : "joiner",
    address = user + "@example.invalid",
    p = await browser.newPage(),
    path = "/" + area + "/signup";
  p.setDefaultTimeout(10000);
  await p.goto(pathToFileURL(pairing).href).catch(() => {});
  await p.waitForURL(origin + "/admin/login");
  await go(p, path);
  for (const [name, value] of Object.entries({
    name: "Trial " + user,
    email: address,
    department: "Sales",
    reason: "Quote follow-up",
  }))
    await p.locator("[name=" + name + "]").fill(value);
  await click(p, "Request access", "button");
  await p.waitForURL("**/signup?verify=1");
  const activate = async () => {
    await click(p, "Activate my invitation");
    await p.getByRole("button").first().click();
    await p.locator('button[value="' + user + '"]').click();
    await p.waitForURL(origin + path);
  };
  await activate();
  await p.getByRole("heading", { name: "Pending" }).waitFor();
  const admin = await sign("administrator");
  await go(admin, mail ? "/mail/admin" : "/admin/access-requests");
  const row = admin
    .locator("details")
    .filter({ hasText: "Trial " + user })
    .last();
  await row.locator("summary").click();
  if (mail) {
    await row.locator("[name=box]").selectOption("sales");
    await row.locator("[name=level]").selectOption("send");
  }
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await admin
    .getByText(/Change recorded/)
    .first()
    .waitFor();
  await go(p, path);
  await activate();
  await p.getByRole("heading", { name: "Active", exact: true }).waitFor();
  await go(p, "/" + area);
  if (mail) {
    await p.locator(".letter").first().waitFor();
    await go(p, "/admin");
    await p.waitForURL(origin + "/admin/login");
  } else {
    await p.getByText("Website administration").waitFor();
    assert.equal(await role(p, "Open Mail").count(), 0);
  }
  console.log(
    "PASS verified signup",
    area,
    "pending → approved → active and separated",
  );
}
async function clientFlows() {
  const p = await sign("sales", true);
  assert.equal((await p.request.get(origin + "/demo/inbox")).status(), 403);
  await click(p, "Compose");
  await p.locator("[name=to]").fill("engineering@vsghindia.com");
  await p.locator("[name=subject]").fill("V22-09 walkthrough");
  await p.locator("[name=body]").fill("Thursday visit");
  await p.locator("[name=file]").setInputFiles({
    name: "visit.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Four network racks"),
  });
  await click(p, "Save draft", "button");
  await p.getByText("Draft saved").waitFor();
  await p.reload();
  await p.locator(".letter").filter({ hasText: "V22-09 walkthrough" }).click();
  assert.equal(await p.locator("[name=body]").inputValue(), "Thursday visit");
  await p.locator("[name=body]").fill("Friday visit");
  await click(p, "Send", "button");
  await p.getByText("Message captured on this Mac").waitFor();
  const owner = await sign("second");
  await go(owner, "/mail/inbox?box=engineering");
  await owner.getByRole("searchbox", { name: "Search mail" }).fill("V22-09");
  await click(owner, "Search", "button");
  await owner.waitForURL("**/*q=V22-09*");
  await owner.locator(".letter").filter({ hasText: "Friday visit" }).click();
  const url =
    origin + (await role(owner, "Download visit.txt").getAttribute("href"));
  assert.equal(
    await (await owner.request.get(url)).text(),
    "Four network racks",
  );
  assert.equal((await p.request.get(url)).status(), 403);
  await click(owner, "Mark read", "button");
  await role(owner, "Mark unread", "button").waitFor();
  await click(owner, "Archive", "button");
  await owner.waitForURL(origin + "/mail/inbox?box=engineering");
  await click(owner, "Archive");
  await owner.locator(".letter").filter({ hasText: "Friday visit" }).click();
  await click(owner, "Move to Inbox", "button");
  await owner.waitForURL(origin + "/mail/inbox?box=engineering");
  await owner.locator(".letter").filter({ hasText: "Friday visit" }).click();
  const detail = owner.url();
  for (const kind of ["Reply all", "Forward"]) {
    await click(owner, kind);
    if (kind === "Forward")
      await owner.locator("[name=to]").fill("review@example.invalid");
    else
      assert.equal(
        await owner.locator("[name=to]").inputValue(),
        "sales@vsghindia.com",
      );
    await owner.locator("[name=body]").fill(kind + " confirmed");
    await click(owner, "Send", "button");
    await owner.getByText("Message captured on this Mac").waitFor();
    await owner.goto(detail);
  }
  const hr = await sign("hr", true);
  await hr
    .getByText("Application for network engineer", { exact: true })
    .waitFor();
  await go(hr, "/mail/inbox?box=sales");
  assert.equal(await hr.locator(".letter").count(), 0);
  const staff = await sign("cmsadmin");
  await go(staff, "/mail");
  await staff.waitForURL("**/mail/signup");
  assert.equal((await staff.request.get(url)).status(), 403);
  await go(owner, "/mail/admin");
  const revoke = owner.locator("form").filter({ hasText: "Pia Thomas" });
  await revoke.getByRole("checkbox").check();
  await revoke.getByRole("button", { name: "Revoke" }).click();
  await owner.getByText(/Change recorded/).waitFor();
  await go(p, "/mail");
  await p.waitForURL("**/mail/login");
  console.log(
    "PASS V22-05/06/09/14 saved draft, edited send, internal receipt, search, read, archive, restore, reply all, forward, attachment scope, HR, CMS only and immediate Sales revocation",
  );
}
async function recovery() {
  const admin = await sign("administrator"),
    second = await sign("second"),
    third = await sign("third");
  const candidate = await browser.newPage();
  await candidate.goto(pathToFileURL(pairing).href).catch(() => {});
  await candidate.waitForURL(origin + "/admin/login");
  await go(candidate, "/mail/login");
  await click(candidate, "Sign in to Mail");
  await candidate.getByRole("button").first().click();
  await candidate.locator('button[value="reserve"]').click();
  await candidate.waitForURL("**/mail/signup");
  const recover = async (p, label) => {
    await go(p, "/admin/access-requests");
    const row = p.locator(".record").filter({ hasText: "SA-3" });
    await row.locator("summary").click();
    if (label === "Propose")
      await row.locator("[name=email]").fill("reserve@example.invalid");
    await row.getByRole("checkbox").check();
    await row.getByRole("button", { name: label }).click();
    await p
      .getByText(/Change recorded/)
      .first()
      .waitFor();
  };
  await recover(admin, "Suspend");
  await go(third, "/mail");
  await third.waitForURL("**/mail/login");
  await recover(admin, "Propose");
  await recover(second, "Confirm replacement");
  const r = await sign("reserve");
  await click(r, "Open Mail");
  await r.locator(".letter").first().waitFor();
  assert.equal(await r.locator(".chooser a").count(), 6);
  console.log(
    "PASS V22-03 two-owner recovery, old sessions revoked, replacement has six mailboxes",
  );
}

try {
  if (process.argv.includes("--register")) {
    assert.equal(process.env.VSGH_REHEARSAL, "1");
    const p = await sign("third");
    await go(p, "/mail/admin");
    const d = p
      .locator("details")
      .filter({ hasText: "Register a company mailbox" });
    await d.locator("summary").click();
    for (const [k, v] of Object.entries({
      name: "Dispatch",
      box: "dispatch",
      signature: "Dispatch team",
    }))
      await d.locator("[name=" + k + "]").fill(v);
    await d.getByRole("button", { name: "Register mailbox" }).click();
    await p.getByText(/Change recorded/).waitFor();
    assert.equal(
      await p
        .locator("tr")
        .filter({ hasText: "dispatch@vsghindia.com" })
        .getByText("Send As", { exact: false })
        .count(),
      3,
    );
    console.log(
      "PASS V22-08 sixth mailbox registered in GUI with all owner grants",
    );
  } else if (process.argv.includes("--extended")) {
    assert.equal(process.env.VSGH_REHEARSAL, "1");
    await clientFlows();
    await recovery();
  } else if (process.argv.includes("--visual")) await visual();
  else if (process.argv.includes("--matrix")) {
    await matrix();
    await onboarding(true);
    await onboarding(false);
  } else await first();
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages())
      console.error(
        new URL(p.url()).pathname,
        (await p.locator("body").innerText()).slice(-490),
      );
  throw e;
} finally {
  await browser.close();
}
