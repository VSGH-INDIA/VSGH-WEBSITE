// Explicitly invoked rehearsal in the persistent fictional Mac database. All changes use the UI.
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import sharp from "sharp";
import { home, origin } from "./config.mjs";

export async function tour({ admin, login, go, guest }) {
  const suffix = randomBytes(3).toString("hex");
  const shot = async (p, n, at) => {
    await p.evaluate(() => document.fonts.ready);
    if (at) await at.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.screenshot({ path: join(home, "tour", n + ".jpg"), quality: 88 });
    console.log("Captured step", n);
  };
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const label = (p, name) => p.getByLabel(name, { exact: true }).first();
  const form = (p, a) =>
    p.locator('form:has(input[name="action"][value="' + a + '"])').first();
  const field = (p, k) => p.locator('[name="' + k + '"]').first();
  const fill = async (p, values) => {
    for (const [k, v] of Object.entries(values)) await field(p, k).fill(v);
  };
  async function submit(p, f) {
    const saved = p.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.url().startsWith(origin + "/admin"),
    );
    await f.getByRole("button").last().click();
    assert((await saved).ok());
    await p.waitForTimeout(480);
    const msg = (await f.locator("output").allTextContents()).join("");
    assert(!msg || msg.startsWith("Saved"), msg);
  }
  async function decide(p, action, text) {
    if (["Publish", "Rollback"].includes(action))
      await label(p, "Confirm public change").check();
    await button(p, action).click();
    await p.waitForFunction((t) => document.body.innerText.includes(t), text);
  }
  const edit = (path) => "/admin/edit?path=" + encodeURIComponent(path);
  await shot(admin, 1);
  const owners = process.env.VSGH_REHEARSAL === "1";
  const tech = await login(owners ? "second" : "technical"),
    biz = await login(owners ? "third" : "business"),
    pub = await login("publisher");
  async function release(path, version) {
    await decide(admin, "Submit", "· IN_REVIEW ·");
    for (const [p, role] of [
      [tech, "technical"],
      [biz, "business"],
    ]) {
      await go(p, edit(path));
      await decide(
        p,
        "Approve " + role + " review",
        "Revision " + version + " · " + role + " · Approved",
      );
    }
    await go(admin, edit(path));
    await decide(admin, "Publish", "· PUBLISHED ·");
  }
  await go(admin, edit("/"));
  const initial = (await admin.locator("main").innerText()).match(
    /Draft (\d+) · Published (\d+)/,
  );
  assert(
    initial && initial[1] === initial[2],
    "Run only on a clean released homepage without a working draft.",
  );
  const old = initial[2],
    v = Number(initial[1]);
  const original = await label(admin, "Summary").inputValue();
  const replacement =
    "Plan reliable coverage for offices and production floors. Start with a walk-through of your site and a review of your network needs.";
  await label(admin, "Summary").fill(replacement);
  await decide(admin, "Save", "· Draft " + (v + 1) + " ·");
  await button(admin, "Preview this revision").click();
  await admin.getByText(replacement).first().waitFor();
  await shot(admin, 2);
  await button(admin, "Exit preview").click();
  await admin.waitForURL("**/admin/content");
  await go(guest, "/");
  assert(!(await guest.locator("main").innerText()).includes(replacement));
  await go(admin, "/admin/media");
  const upload = form(admin, "upload");
  const filename = "campus-switch-" + suffix + ".webp";
  const hero = await sharp("public/images/network-hero.webp")
    .resize(1280)
    .modulate({ hue: 45, brightness: 1.15 })
    .webp({ quality: 86 })
    .toBuffer();
  await field(upload, "file").setInputFiles({
    name: filename,
    mimeType: "image/webp",
    buffer: hero,
  });
  await fill(upload, {
    rights: "Local rehearsal using the existing site illustration",
    alt: "Network rack and connected switch ports",
  });
  await submit(admin, upload);
  await go(pub, "/admin/media");
  const card = pub.locator("article").filter({ hasText: filename });
  await button(card, "Save").click();
  const src = await card.getByText("View approved image").getAttribute("href");
  await shot(pub, 3, card);
  const slug = "campus-wireless-survey-" + suffix,
    service = "/it-solutions/" + slug;
  const title = "Campus wireless survey";
  await go(admin, "/admin/services?create=1");
  const create = form(admin, "create");
  await fill(create, {
    title,
    slug,
    summary: "Map indoor coverage and plan roaming between work areas.",
    scope: "Walk the floor with the site team and record weak signal areas.",
    deliverables: "Coverage observations and proposed access point locations.",
    exclusions: "Cabling and equipment supply require a separate quotation.",
  });
  await shot(admin, 4, create);
  await submit(admin, create);
  await go(admin, edit(service));
  await label(admin, "Image").selectOption("/images/network-hero.webp");
  await label(admin, "Alt").fill("Network infrastructure");
  await decide(admin, "Save", "· Draft 2 ·");
  await release(service, 2);
  await go(admin, edit("/"));
  await label(admin, "Image").selectOption(src);
  await label(admin, "Alt").fill("Network rack and connected switch ports");
  await label(admin, "Featured 1").selectOption(service);
  await decide(admin, "Save", "· Draft " + (v + 2) + " ·");
  await release("/", v + 2);
  await go(guest, "/");
  assert((await guest.locator("main").innerText()).includes(replacement));
  assert(
    (await guest.locator(".net-hero img").first().getAttribute("src")).includes(
      src,
    ),
  );
  await shot(guest, 5);
  const refs = [];
  for (const type of ["network-site-survey", "network-rfq"]) {
    await go(guest, service);
    await guest
      .locator('main a[href*="enquiry=' + type + '"]')
      .first()
      .click();
    await guest.waitForFunction(
      (t) => document.querySelector('[name="enquiryType"]')?.value === t,
      type,
    );
    await fill(guest, {
      name: "Nisha Varma",
      email: "customer@example.invalid",
      organization: "Orchid Looms",
      message:
        "We are expanding the sample room. Please review wireless coverage for 36 new workstations.",
    });
    await field(guest, "consent").check();
    await guest.waitForTimeout(1050);
    const result = guest.waitForResponse(
      (r) =>
        r.url() === origin + "/api/contact" && r.request().method() === "POST",
    );
    await button(guest, "Submit enquiry").click();
    const response = await result;
    assert.equal(response.status(), 201);
    const { reference } = await response.json();
    assert(reference);
    refs.push(reference);
    const receipt = guest.getByText(new RegExp(reference)).first();
    await receipt.waitFor();
    if (refs.length === 1) await shot(guest, 6, receipt);
  }
  assert.notEqual(...refs);
  for (const p of [admin, tech, biz, pub]) await p.close();
  const owner = await login("administrator");
  for (let n = 0; n < 20; n++) {
    await go(owner, "/demo/inbox");
    const text = await owner.locator("main").innerText();
    if (refs.every((ref) => text.split(ref).length >= 5)) break;
    await owner.waitForTimeout(1500);
  }
  for (const ref of refs)
    assert.equal(
      await owner.locator("article").filter({ hasText: ref }).count(),
      2,
    );
  const message = owner
    .locator("article")
    .filter({ hasText: refs[0] })
    .filter({ hasText: "Open in CMS" });
  assert((await message.innerText()).includes(title));
  await shot(owner, 7, message);
  await message.getByText("Open in CMS").click();
  await owner.waitForURL(origin + "/admin/enquiries?id=" + refs[0]);
  const detail = "/admin/enquiries?id=" + refs[0];
  async function update(status, person, note) {
    await go(owner, detail);
    const f = form(owner, "lead");
    await field(f, "status").selectOption(status);
    const option = field(f, "employee")
      .locator("option")
      .filter({ hasText: person });
    await field(f, "employee").selectOption(await option.getAttribute("value"));
    await fill(f, {
      note,
      follow_up: new Date(Date.now() + 86400000 + 19800000)
        .toISOString()
        .slice(0, 10),
    });
    await submit(owner, f);
  }
  await update(
    "ASSIGNED",
    "Ananya",
    "Confirm availability for the walkthrough.",
  );
  await update(
    "CONTACTED",
    "Kabir",
    "Kabir will coordinate both customer buildings.",
  );
  await update(
    "QUALIFIED",
    "Kabir",
    "Agreed the sample room layout and survey scope.",
  );
  await go(owner, detail);
  await shot(owner, 8, form(owner, "lead"));
  const conversion = form(owner, "convert");
  const company = field(conversion, "tenant")
    .locator("option")
    .filter({ hasText: "Orchid Looms" });
  await field(conversion, "tenant").selectOption(
    await company.getAttribute("value"),
  );
  await fill(conversion, {
    title: "Sample room wireless extension",
    scope:
      "Verify coverage for 36 workstations and propose access point locations.",
    next: "Confirm the floor plan",
  });
  await submit(owner, conversion);
  await owner.getByRole("link", { name: "Open project", exact: true }).click();
  const progress = form(owner, "project");
  await field(progress, "stage").selectOption("ACTIVE");
  await field(progress, "milestone").fill("Floor plan received");
  await submit(owner, progress);
  await shot(owner, 9, progress);
  const client = await login("customer");
  await client
    .getByText("Floor plan received", { exact: false })
    .first()
    .waitFor();
  const subject = "Sample room roaming check";
  await label(client, "Subject").fill(subject);
  await label(client, "Description").fill(
    "Could we include the doorway to the dispatch hall in the walk test?",
  );
  await button(client, "Open ticket").click();
  await client.getByText(subject + " · OPEN").waitFor();
  await go(owner, "/admin/support");
  const issue = owner.locator("article").filter({ hasText: subject }).first();
  const t = form(issue, "ticket");
  const ticket = await field(t, "id").inputValue();
  for (const [status, note] of [
    ["IN_PROGRESS", "Internal only · ask Kabir to take a spare scanner."],
    ["RESOLVED", "The dispatch doorway is now on the walk test plan."],
  ]) {
    await go(owner, "/admin/support?id=" + ticket);
    await field(t, "employee").selectOption(
      await field(t, "employee")
        .locator("option")
        .filter({ hasText: "Kabir" })
        .getAttribute("value"),
    );
    await field(t, "status").selectOption(status);
    await field(t, "note").fill(note);
    if (status === "RESOLVED") {
      await field(t, "audience").selectOption("public");
      await field(t, "confirm").check();
    }
    await submit(owner, t);
  }
  await shot(owner, 10, issue);
  await client.reload();
  await client
    .getByText(/dispatch doorway is now/)
    .first()
    .waitFor();
  assert(!(await client.locator("main").innerText()).includes("spare scanner"));
  await go(owner, edit("/"));
  await owner.locator('select[name="target"]').selectOption(old);
  await decide(owner, "Rollback", "Published " + old);
  await shot(owner, 11, owner.locator("#history"));
  await go(guest, "/");
  assert((await guest.locator("main").innerText()).includes(original));
  assert(!(await guest.locator("main").innerText()).includes(replacement));
  assert(
    !(
      await guest.locator(".net-hero img").first().getAttribute("src")
    ).includes(src),
  );
  await go(owner, detail);
  await owner.getByText("Open project").first().waitFor();
  await owner
    .getByRole("link", { name: "Sign out", exact: true })
    .first()
    .click();
  await owner.getByRole("button", { name: /sign out/i }).click();
  await owner.waitForURL((u) => !u.pathname.startsWith("/api/auth"));
  const signedOut = await owner.context().newPage();
  await signedOut.goto(origin + detail);
  await signedOut.waitForURL(
    (u) =>
      u.pathname === "/admin/login" && u.searchParams.get("lead") === refs[0],
  );
  await signedOut.getByRole("heading", { name: "Staff sign-in" }).waitFor();
  assert(
    !(await signedOut.locator("main").innerText()).includes("Orchid Looms"),
  );
  await shot(signedOut, 12);
  await writeFile(
    join(home, "journey.json"),
    JSON.stringify(
      {
        completed: new Date().toISOString(),
        service,
        refs,
        ticket,
        old,
        updated: v + 2,
        restored: old,
        humanAcceptance: false,
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  console.log("PASS local owner rehearsal. Human acceptance pending.");
}
