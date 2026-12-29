import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { origin, pairing, accounts, home } from "./config.mjs";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
assert(!process.env.VERCEL);
const browser = await chromium.launch();
const go = async (p, path) => {
  const response = await p.goto(origin + path, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(response.status(), 200, path + " returned " + response.status());
  await p.locator("h1").first().waitFor();
};
async function login(subject) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) =>
    console.error("Page error", e.message.slice(0, 110)),
  );
  await p.goto(pathToFileURL(pairing).href).catch(() => {});
  await p.waitForURL(origin + "/admin/login");
  const portal = !accounts[subject][2];
  if (portal) await go(p, "/portal");
  await p
    .getByRole("link", {
      name: portal
        ? "Sign in to your account"
        : "Continue with company sign-in",
    })
    .click();
  await p.getByRole("button").first().click();
  await p.locator('button[value="' + subject + '"]').click();
  await p.waitForURL(origin + (portal ? "/portal" : "/admin"));
  await p.locator("h1").first().waitFor();
  console.log("Signed in", subject);
  return p;
}
async function navigation(p, id) {
  // Quick actions and sidebar links can have identical labels and URLs.
  // Check every instance in document order, including duplicated destinations.
  const controls = p.locator("main a:visible");
  assert.equal(
    await p
      .locator(
        'main button:visible:not([aria-label="Toggle navigation"]), main [role="button"]:visible, main input[type="submit"]:visible',
      )
      .count(),
    0,
    "Add a behavioural check for each new dashboard button",
  );
  const toggle = p.getByRole("button", { name: "Toggle navigation" });
  if (await toggle.isVisible()) {
    await toggle.click();
    await p.locator(".mini").waitFor();
    await toggle.click();
    await p.locator(".mini").waitFor({ state: "detached" });
  }
  const links = await controls.evaluateAll((els) =>
    els.map((a) => [a.innerText, a.getAttribute("href")]),
  );
  const checked = [];
  const visited = new Set();

  for (const [index, [name, path]] of links.entries()) {
    if (path === "/api/auth/signout") continue;
    if (visited.has(path) && path.startsWith("/admin?day=")) continue;
    visited.add(path);
    const link = controls.nth(index);
    assert.equal(await link.getAttribute("href"), path, name);
    await link.click();
    if (path === "/mail" || path === "/portal")
      await p.waitForURL((u) => u.pathname.startsWith(path));
    else await p.waitForURL(origin + path);
    await p.locator("h1").first().waitFor();
    assert(
      !/not found|server error|application error|something went wrong/i.test(
        await p.locator("h1").first().innerText(),
      ),
      name,
    );
    if (path.includes("#")) await p.locator("#" + path.split("#")[1]).waitFor();
    if (path.includes("create=1"))
      await p.getByRole("button", { name: "Create service draft" }).waitFor();
    checked.push([name, path]);
    await go(p, "/admin");
  }
  await p.getByRole("link", { name: "Sign out", exact: true }).first().click();
  await p.getByRole("button", { name: /sign out/i }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/api/auth"));
  // Use a new tab so the automatic post-logout redirect cannot race goto.
  const signedOut = await p.context().newPage();
  await go(signedOut, "/admin");
  assert.equal(new URL(signedOut.url()).pathname, "/admin/login");
  await signedOut.close();
  checked.push(["Sign out", "/api/auth/signout"]);
  await writeFile(
    join(
      home,
      id === "administrator" ? "navigation.json" : "navigation-" + id + ".json",
    ),
    JSON.stringify(checked, null, 2),
  );
  console.log(
    "PASS",
    id,
    checked.length,
    "dashboard links including sign-out.",
  );
}
try {
  const guest = await browser.newPage();
  assert.equal((await guest.request.get(origin + "/demo/inbox")).status(), 403);
  await go(guest, "/admin");
  assert.equal(new URL(guest.url()).pathname, "/admin/login");
  const admin = await login("administrator");
  await mkdir(join(home, "tour"), { recursive: true });
  await admin.screenshot({ path: join(home, "overview.jpg") });
  if (process.argv.includes("--tour")) {
    const { tour } = await import("./tour.mjs");
    await tour({ admin, login, go, guest });
  } else {
    const remaining = [
      "administrator",
      "technical",
      "business",
      "publisher",
      "employee-a",
      "employee-b",
      "editor",
      "auditor",
      "customer",
      "outsider",
    ];
    async function verifyRole(id) {
      const p = id === "administrator" ? admin : await login(id);
      const s = await p.locator("main").innerText();
      if (accounts[id][2]) {
        assert(s.includes("Signed in as " + accounts[id][2]));
        await navigation(p, id);
      } else {
        assert(s.includes(accounts[id][1].split(" ·")[0]));
        assert(!s.includes("Check technician availability"));
      }
      await p.context().close();
    }
    for (let i = 0; i < remaining.length; i += 4) {
      await Promise.all(remaining.slice(i, i + 4).map(verifyRole));
    }
  }
} catch (e) {
  for (const p of browser.contexts().flatMap((c) => c.pages()))
    console.error(
      new URL(p.url()).pathname,
      (
        await p
          .locator("body")
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(0, 140),
    );
  console.error(
    e.message.replace(/\?.*/g, "").slice(0, 600),
    e.stack
      .split("\n")
      .filter((line) => line.includes("scripts/demo"))
      .join("\n"),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
