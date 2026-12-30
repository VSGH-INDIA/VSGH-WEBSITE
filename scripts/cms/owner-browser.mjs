import { chromium } from "playwright";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import pg from "pg";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
const {
  DATABASE_URL,
  PLAYWRIGHT_TEST_BASE_URL: root,
  VSGH_TEST_SUBJECT_FILE: control,
  VSGH_EVIDENCE: dir,
} = process.env;
assert(
  !process.env.VERCEL &&
    !process.env.RESEND_API_KEY &&
    process.env.LOCAL_CAPTURE === "true" &&
    control &&
    dir &&
    new URL(root).hostname === "127.0.0.1" &&
    new URL(DATABASE_URL).hostname === "127.0.0.1" &&
    new URL(DATABASE_URL).pathname.endsWith("_v2") &&
    new URL(process.env.OIDC_ISSUER).hostname === "localhost",
);
mkdirSync(dir, { recursive: true });
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const sql = async (q, args) => (await db.query(q, args)).rows;
const browser = await chromium.launch();
const slug = "uat-office-" + randomBytes(3).toString("hex"),
  service = "/it-solutions/" + slug,
  company = "VSGH UAT " + slug;
const edit = (path) => "/admin/edit?path=" + encodeURIComponent(path);
const button = (p, name) => p.getByRole("button", { name, exact: true });
const label = (p, name) => p.getByLabel(name, { exact: true }).first();
const form = (p, action) =>
  p
    .locator("form")
    .filter({ has: p.locator('input[name="action"][value="' + action + '"]') })
    .first();
const field = (f, name) => f.locator('[name="' + name + '"]').first();
const go = async (p, path) => {
  console.log("Open", path.split("?")[0]);
  await p.goto(root + path, { waitUntil: "domcontentloaded" });
  if (path.startsWith("/admin") || path.startsWith("/portal"))
    await p.locator("h1").first().waitFor();
};
const view = async (p, filename) => {
  await p.evaluate(() => document.fonts.ready);
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    filename + " overflow",
  );
  await p.screenshot({ path: dir + "/" + filename + ".jpg", quality: 80 });
};
async function login(name, portal = false, deny = false) {
  writeFileSync(control, name);
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    reducedMotion: "reduce",
    viewport: { width: 1366, height: 900 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  await go(p, portal ? "/portal" : "/admin/login");
  await p
    .getByRole("link", {
      name: portal
        ? "Sign in to your account"
        : "Continue with company sign-in",
    })
    .click();
  await p.getByRole("button").first().click();
  await p.waitForURL(
    (u) =>
      u.pathname === (deny ? "/api/auth/error" : portal ? "/portal" : "/admin"),
  );
  return p;
}
const submit = async (p, f) => {
  const response = p.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().startsWith(root + "/admin"),
  );
  await f.getByRole("button").last().click();
  await response;
  await p.waitForTimeout(350);
  await p.waitForLoadState("domcontentloaded");
  const output = await f.locator("output").allTextContents();
  if (
    output.some((s) => s && !s.startsWith("Saved") && !s.startsWith("Saving"))
  )
    throw Error(output.join(""));
};
async function decision(p, action, expected) {
  if (["Publish", "Rollback", "Unpublish"].includes(action))
    await label(p, "Confirm public change").check();
  await button(p, action).click();
  try {
    await p.waitForFunction(
      (x) => document.body.innerText.includes(x),
      expected,
    );
  } catch {
    throw Error(
      action + " " + (await p.locator("output").allTextContents()).join(" "),
    );
  }
}
let timer;
let phase = "login";
try {
  const owner = await login("administrator"),
    tech = await login("technical"),
    biz = await login("business"),
    pub = await login("publisher");
  await login("unassigned", false, true);
  const auditor = await login("auditor");
  await go(auditor, "/admin/audit");
  assert((await auditor.locator("body").innerText()).includes("Audit history"));
  await sql(
    'update sessions set expires=now()-interval \'1 minute\' where "userId" in (select "userId" from accounts where "providerAccountId"=$1)',
    ["auditor"],
  );
  await go(auditor, "/admin/audit");
  assert.equal(new URL(auditor.url()).pathname, "/admin/login");
  await view(owner, "dashboard");
  await owner.setViewportSize({ width: 390, height: 844 });
  await view(owner, "phone");
  const mobileEdit = owner.getByRole("link", {
    name: "Edit homepage",
    exact: true,
  });
  await mobileEdit.focus();
  await owner.keyboard.press("Enter");
  await label(owner, "Summary").waitFor();
  await view(owner, "phone-editor");
  await go(owner, "/admin");
  await owner.setViewportSize({ width: 1366, height: 900 });
  const review = async (path, version) => {
    await decision(owner, "Submit", "· IN_REVIEW ·");
    for (const [p, r] of [
      [tech, "technical"],
      [biz, "business"],
    ]) {
      await go(p, edit(path));
      await decision(
        p,
        "Approve " + r + " review",
        "Revision " + version + " · " + r + " · Approved",
      );
    }
    await go(owner, edit(path));
    await decision(owner, "Publish", "· PUBLISHED ·");
  };
  phase = "staff";
  for (const name of ["employee-a", "employee-b"]) {
    if (
      (await sql("select 1 from staff where subject=$1 and active", [name]))
        .length
    )
      continue;
    await go(owner, "/admin/users");
    const f = form(owner, "invite-staff");
    await field(f, "display").fill("VSGH UAT " + name);
    await field(f, "email").fill(name + "@example.invalid");
    await submit(owner, f);
  }
  const A = await login("employee-a"),
    B = await login("employee-b");
  const people = Object.fromEntries(
    (await sql("select id,subject from staff")).map((s) => [s.subject, s.id]),
  );
  console.log(
    "AC01 verified claims, denied unassigned identity and invited employees",
  );
  phase = "image";
  await go(owner, "/admin/media");
  const f = form(owner, "upload"),
    filename = slug + ".png";
  const image = await sharp("public/images/network-hero.webp")
    .resize(480)
    .modulate({ hue: Math.floor(Math.random() * 300) + 10 })
    .png()
    .toBuffer();
  await field(f, "file").setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await field(f, "rights").fill("UAT invalid upload");
  await field(f, "alt").fill("invalid");
  await f.getByRole("button").last().click();
  await f.getByText(/decodable JPEG/).waitFor();
  assert.equal(
    (await sql("select 1 from media where name='invalid.png'")).length,
    0,
  );
  await field(f, "file").setInputFiles({
    name: filename,
    mimeType: "image/png",
    buffer: image,
  });
  await field(f, "rights").fill("VSGH UAT · local derivative");
  await field(f, "alt").fill("VSGH UAT network rack");
  await submit(owner, f);
  await go(pub, "/admin/media");
  const card = pub.locator("article").filter({ hasText: filename });
  await button(card, "Save").click();
  const src = await card.getByText("View approved image").getAttribute("href");
  await view(pub, "media");
  phase = "service";
  await go(owner, "/admin/services?create=1");
  const create = form(owner, "create");
  for (const [k, v] of Object.entries({
    title: "VSGH UAT – Office Network Setup",
    slug,
    summary: "Discuss a small office network for a new location.",
    scope: "Office network planning",
    deliverables: "Survey brief",
    exclusions: "No construction or guarantees",
  }))
    await field(create, k).fill(v);
  await view(owner, "service");
  await submit(owner, create);
  const visitor = await browser.newPage();
  assert.equal((await visitor.request.get(root + service)).status(), 404);
  await go(owner, edit(service));
  await label(owner, "Image").selectOption("/images/network-hero.webp");
  await label(owner, "Alt").fill("Switch illustration");
  await label(owner, "Expires On").fill(
    new Date(Date.now() + 86400000 * 90).toISOString().slice(0, 10),
  );
  await owner
    .getByRole("group", { name: "Industry Paths", exact: true })
    .getByText("Add item")
    .click();
  await decision(owner, "Save", "· Draft 2 ·");
  await review(service, 2);
  await go(visitor, service);
  assert.match(await visitor.locator("h1").innerText(), /VSGH UAT/);
  phase = "homepage";
  await go(owner, edit("/"));
  const initial = (
    await sql("select draft,published from documents where path='/'")
  )[0];
  const old = await visitor.request.get(root + "/images/network-hero.webp");
  await label(owner, "Summary").fill(
    "VSGH UAT · Discuss a network survey and your site requirements.",
  );
  await label(owner, "Image").selectOption(src);
  await label(owner, "Alt").fill("VSGH UAT network rack");
  await label(owner, "Featured 1").selectOption(service);
  await label(owner, "Primary Label").fill("Arrange a site survey");
  await decision(owner, "Save", "· Draft " + (initial.draft + 1) + " ·");
  await button(owner, "Preview this revision").click();
  await owner
    .getByText(/VSGH UAT · Discuss/)
    .first()
    .waitFor();
  for (const name of ["Mobile", "Tablet"]) {
    await owner.getByRole("link", { name, exact: true }).click();
    await owner
      .locator(
        'iframe[title="' + name.toLowerCase() + ' private page preview"]',
      )
      .waitFor();
    await owner.frameLocator("iframe").locator("h1").waitFor();
    await view(owner, "preview-" + name.toLowerCase());
  }
  await button(owner, "Exit preview").click();
  await owner.waitForURL("**/admin/content");
  await go(visitor, "/");
  assert(
    !(await visitor.locator("body").innerText()).includes("VSGH UAT · Discuss"),
  );
  await go(owner, edit("/"));
  await review("/", initial.draft + 1);
  async function verifyHome(isNew) {
    for (const width of [390, 1440]) {
      const p = await browser.newPage({ viewport: { width, height: 900 } });
      await go(p, "/");
      assert.equal(
        (await p.locator(".net-lede").first().textContent()).includes(
          "VSGH UAT · Discuss",
        ),
        isNew,
      );
      assert.equal(
        await p
          .getByRole("link", { name: "Arrange a site survey", exact: true })
          .count(),
        isNew ? 1 : 0,
      );
      const photo = p.locator(".net-hero img").first();
      await photo.evaluate((i) => i.decode());
      assert.equal((await photo.getAttribute("src")).includes(src), isNew);
      assert.equal(
        (await p
          .locator('#network-solutions a[href="' + service + '"]')
          .count()) > 0,
        isNew,
      );
      await p.close();
    }
    assert.equal((await visitor.request.get(root + src)).status(), 200);
    assert.deepEqual(
      await (
        await visitor.request.get(root + "/images/network-hero.webp")
      ).body(),
      await old.body(),
    );
  }
  await verifyHome(true);
  console.log(
    "AC02–04 draft isolation, independent publication, media replacement, service and featuring",
  );
  phase = "intake";
  await sql("delete from rate_windows");
  const refs = [];
  const tick = () =>
    fetch(root + "/api/dispatch", {
      headers: { authorization: "Bearer " + process.env.CRON_SECRET },
    }).catch(() => {});
  assert.equal((await fetch(root + "/api/dispatch")).status, 404);
  for (const type of ["network-site-survey", "network-rfq"]) {
    await go(visitor, service);
    await visitor
      .locator('main a[href*="enquiry=' + type + '"]')
      .first()
      .click();
    await visitor.locator('[name="enquiryType"]').waitFor();
    await visitor.waitForFunction(
      (t) => document.querySelector('[name="enquiryType"]').value === t,
      type,
    );
    assert(new URL(visitor.url()).searchParams.get("source") === service);
    for (const [k, v] of Object.entries({
      name: "VSGH UAT Contact",
      email: "customer@example.invalid",
      organization: company,
      message: "VSGH UAT test request for a new office network.",
    }))
      await field(visitor, k).fill(v);
    await field(visitor, "consent").check();
    if (type === "network-site-survey") {
      await visitor.route(
        root + "/api/contact",
        async (route) => {
          const stored = await route.fetch();
          assert.equal(stored.status(), 201);
          await route.abort("failed");
        },
        { times: 1 },
      );
      await visitor.waitForTimeout(900);
      await button(visitor, "Submit enquiry").click();
      await visitor.getByText(/could not send your enquiry/).waitFor();
      assert.equal(await field(visitor, "organization").inputValue(), company);
    }
    await visitor.waitForTimeout(900);
    const response = visitor.waitForResponse(
      (r) =>
        r.url() === root + "/api/contact" && r.request().method() === "POST",
    );
    await button(visitor, "Submit enquiry").click();
    const r = await response;
    assert.equal(r.status(), 201);
    const { reference } = await r.json();
    assert(reference);
    await visitor.getByText(new RegExp(reference)).waitFor();
    refs.push(reference);
    if (refs.length === 1) {
      const repeat = await visitor.request.post(root + "/api/contact", {
        headers: { origin: root },
        data: r.request().postDataJSON(),
      });
      assert.equal((await repeat.json()).reference, reference);
    }
  }
  assert.notEqual(...refs);
  await owner.close();
  assert.equal(
    (
      await sql(
        "select 1 from outbox where enquiry_id=any($1) and state='PENDING'",
        [refs],
      )
    ).length,
    2,
  );
  timer = setInterval(tick, 1200);
  for (let i = 0; i < 15; i++) {
    if (
      (
        await sql(
          "select 1 from outbox where enquiry_id=any($1) and state='PROVIDER_ACCEPTED'",
          [refs],
        )
      ).length === 2
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.equal(
    (
      await sql(
        "select 1 from enquiries e join outbox o on o.enquiry_id=e.id join enquiry_events ev on ev.enquiry_id=e.id and ev.action='RECEIVED' where e.id=any($1) and o.event_kind='INTAKE' and o.provider_id like 'local-%' and source_title like 'VSGH UAT%'",
        [refs],
      )
    ).length,
    2,
  );
  console.log(
    "AC05–06 two browser submissions, one replay, two references and two automatically captured intake events. Local only.",
  );
  for (const row of await sql(
    "select id,enquiry_id from outbox where enquiry_id=any($1) and event_kind='INTAKE'",
    [refs],
  )) {
    const mail = JSON.parse(
      readFileSync(
        process.env.LOCAL_CAPTURE_DIRECTORY + "/" + row.id + ".json",
        "utf8",
      ),
    );
    assert(
      mail.subject.includes(row.enquiry_id) &&
        mail.text.includes("VSGH UAT – Office Network Setup") &&
        mail.text.includes(root + "/admin/enquiries?id=" + row.enquiry_id),
    );
    assert(!mail.text.includes("customer@example.invalid"));
    assert.deepEqual(mail.to, ["capture@example.invalid"]);
  }
  const admin = await login("administrator");
  phase = "assignment";
  const detail = "/admin/enquiries?id=" + refs[0];
  const update = async (status, who, note) => {
    await go(admin, detail);
    const f = form(admin, "lead");
    await field(f, "status").selectOption(status);
    await field(f, "employee").selectOption(people[who]);
    await field(f, "follow_up").fill(
      new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    );
    await field(f, "note").fill(note);
    await submit(admin, f);
  };
  await update("ASSIGNED", "employee-a", "VSGH UAT handoff");
  await go(A, detail);
  assert((await A.locator("body").innerText()).includes(company));
  await update("CONTACTED", "employee-b", "Reassign to B");
  await go(A, detail);
  assert(!(await A.locator("body").innerText()).includes(company));
  await go(B, detail);
  assert((await B.locator("body").innerText()).includes(company));
  const checkEmployeeMail = async (kind, reference, link) => {
    const deadline = Date.now() + 12000;
    let alerts = [];
    do {
      alerts = await sql(
        "select id,state from outbox where event_kind=$1 and employee=$2 and coalesce(enquiry_id,ticket_id)=$3 order by created_at",
        [kind, people["employee-b"], reference],
      );
      if (alerts.length && alerts.every((a) => a.state === "PROVIDER_ACCEPTED"))
        break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    } while (Date.now() < deadline);
    assert(
      alerts.length && alerts.every((a) => a.state === "PROVIDER_ACCEPTED"),
      kind + " capture pending",
    );
    for (const alert of alerts) {
      const message = JSON.parse(
        readFileSync(
          process.env.LOCAL_CAPTURE_DIRECTORY + "/" + alert.id + ".json",
          "utf8",
        ),
      );
      assert.deepEqual(message.to, ["capture@example.invalid"]);
      assert(
        message.subject.includes(reference) &&
          message.text.includes(root + link),
      );
      assert.doesNotMatch(
        JSON.stringify(message),
        /Private UAT triage|Reassign to B|VSGH UAT handoff|customer@example.invalid/,
      );
    }
    return alerts.length;
  };
  assert.equal(await checkEmployeeMail("ASSIGNMENT", refs[0], detail), 1);
  console.log(
    "PASS AC07 one reassignment alert for employee B without lead notes",
  );
  await update("QUALIFIED", "employee-b", "Site review agreed");
  await go(admin, detail);
  await form(admin, "lead").scrollIntoViewIfNeeded();
  await view(admin, "lead");
  const restricted = await B.request.post(root + "/admin/export", {
    headers: { origin: root },
  });
  assert.equal(restricted.status(), 200);
  assert.deepEqual(
    (await restricted.json()).map((r) => r.id),
    [refs[0]],
  );
  assert.deepEqual(
    await (
      await A.request.post(root + "/admin/export", {
        headers: { origin: root },
      })
    ).json(),
    [],
  );
  await sql(
    "insert into enquiries(request_key,hash,category,details,notice) select gen_random_uuid(),'fixture','network-rfq',jsonb_build_object('organization','Pagination UAT '||n),'fixture' from generate_series(1,55) n",
  );
  await go(admin, "/admin/enquiries?page=2");
  assert((await admin.locator("body").innerText()).includes(refs[0]));
  await go(admin, "/admin/enquiries?find=" + refs[0]);
  assert.equal(await admin.locator("article").count(), 1);
  phase = "customer";
  await go(admin, "/admin/customers");
  const customer = form(admin, "customer");
  await field(customer, "name").fill(company);
  await field(customer, "contact").fill("VSGH UAT Contact");
  await submit(admin, customer);
  const org = (await sql("select id from tenants where name=$1", [company]))[0]
    .id;
  const invite = admin
    .locator("article")
    .filter({ hasText: company })
    .locator('form:has(input[value="invite-member"])');
  await field(invite, "display").fill("VSGH UAT Customer");
  await field(invite, "email").fill("customer@example.invalid");
  await submit(admin, invite);
  phase = "conversion";
  await go(admin, detail);
  const conversion = form(admin, "convert");
  await field(conversion, "tenant").selectOption(org);
  await field(conversion, "title").fill(company);
  await field(conversion, "scope").fill("UAT office survey");
  await field(conversion, "next").fill("Site review");
  await submit(admin, conversion);
  const project = (
    await sql("select id from customer_projects where lead=$1", [refs[0]])
  )[0].id;
  await go(admin, "/admin/work?id=" + project);
  const progress = form(admin, "project");
  await field(progress, "stage").selectOption("ACTIVE");
  await field(progress, "milestone").fill("VSGH UAT survey completed");
  await submit(admin, progress);
  await view(admin, "project");
  phase = "ticket";
  const client = await login("customer", true);
  await go(client, "/portal?tenant=" + org);
  assert(
    (await client.locator("body").innerText()).includes(
      "VSGH UAT survey completed",
    ),
  );
  phase = "private handover";
  const download = root + "/portal/documents/" + project;
  for (const version of [1, 2]) {
    await go(B, "/admin/work?id=" + project);
    const upload = form(B, "handover");
    await field(upload, "file").setInputFiles({
      name: "handover-" + version + ".txt",
      mimeType: "text/plain",
      buffer: Buffer.from("UAT version " + version),
    });
    await submit(B, upload);
    const privateRead = await client.request.get(download);
    if (version === 1) assert.equal(privateRead.status(), 404);
    else assert.equal(await privateRead.text(), "UAT version 1");
    await go(admin, "/admin/work?id=" + project);
    const release = form(admin, "release-file");
    await field(release, "review").check();
    await submit(admin, release);
    const current = await client.request.get(download);
    assert.equal(await current.text(), "UAT version " + version);
    assert.match(current.headers()["cache-control"], /no-store/);
    assert.equal((await A.request.get(download)).status(), 404);
  }
  await go(admin, "/admin/work?id=" + project);
  await submit(admin, form(admin, "withdraw-file"));
  assert.equal((await client.request.get(download)).status(), 404);
  console.log(
    "PASS AC08 staff quarantine, separate release, replacement and withdrawal",
  );
  phase = "ticket";
  await label(client, "Subject").fill(company);
  await label(client, "Description").fill("VSGH UAT service request");
  await button(client, "Open ticket").click();
  await client.getByText(company + " · OPEN").waitFor();
  const ticket = (
    await sql("select id from tickets where tenant_id=$1", [org])
  )[0].id;
  const respond = async (status, note, internal) => {
    await go(admin, "/admin/support?id=" + ticket);
    const f = form(admin, "ticket");
    await field(f, "employee").selectOption(people["employee-b"]);
    await field(f, "status").selectOption(status);
    await field(f, "note").fill(note);
    if (!internal) {
      await field(f, "audience").selectOption("public");
      await field(f, "confirm").check();
    }
    await submit(admin, f);
  };
  await respond("IN_PROGRESS", "Private UAT triage", true);
  await respond("RESOLVED", "VSGH UAT issue resolved", false);
  await checkEmployeeMail("TICKET", ticket, "/admin/support?id=" + ticket);
  console.log("PASS AC08 ticket notifications exclude private triage");
  await view(admin, "ticket");
  await client.reload();
  await client
    .getByText(/VSGH UAT issue resolved/)
    .first()
    .waitFor();
  assert(
    !(await client.locator("body").innerText()).includes("Private UAT triage"),
  );
  console.log(
    "AC07–08 reassignment, old queue denial, conversion, milestone and two-audience support passed",
  );
  phase = "restore";
  await go(admin, edit("/"));
  await button(admin, "Preview revision " + initial.published).click();
  await admin.getByRole("button", { name: "Exit preview" }).waitFor();
  assert(
    !(await admin.locator(".net-lede").first().innerText()).includes(
      "VSGH UAT",
    ),
  );
  await button(admin, "Exit preview").click();
  await admin.waitForURL("**/admin/content");
  for (const [v, isNew] of [
    [initial.published, false],
    [initial.draft + 1, true],
    [initial.published, false],
  ]) {
    await go(admin, edit("/"));
    await admin.locator('select[name="target"]').selectOption(String(v));
    await decision(admin, "Rollback", "Published " + v);
    await verifyHome(isNew);
  }
  await sql(
    "update publication_checks set refreshed_at=null where release_id=(select release_id from publication_checks where path='/' order by refreshed_at desc limit 1)",
  );
  await go(admin, edit("/"));
  await submit(admin, form(admin, "refresh"));
  await form(admin, "refresh").waitFor({ state: "detached" });
  assert.equal(
    (
      await sql(
        "select 1 from publication_checks where path='/' and refreshed_at is null",
      )
    ).length,
    0,
  );
  await go(admin, edit("/"));
  await admin.locator("#history").scrollIntoViewIfNeeded();
  await view(admin, "history");
  await go(admin, "/admin/notifications");
  await admin.getByText(/Provider acceptance does not confirm/).waitFor();
  await view(admin, "health");
  clearInterval(timer);
  const health = async () =>
    (
      await fetch(root + "/api/health", {
        headers: { authorization: "Bearer " + process.env.CRON_SECRET },
      })
    ).status;
  await sql(
    "update operations set updated_at=now()-interval '10 minutes' where key='worker'",
  );
  assert.equal(await health(), 503);
  await tick();
  assert.equal(await health(), 204);
  timer = setInterval(tick, 1200);
  console.log("PASS stale worker detected and recovered");
  assert.equal(
    (await sql("select 1 from enquiries where id=any($1)", [refs])).length,
    2,
  );
  assert.equal(
    (
      await sql("select 1 from tickets where id=$1 and status='RESOLVED'", [
        ticket,
      ])
    ).length,
    1,
  );
  phase = "service rename";
  await go(admin, edit(service));
  const renamed = service + "-new";
  await label(admin, "Page slug").fill(slug + "-new");
  await decision(admin, "Save", "· Draft 3 ·");
  await decision(admin, "Submit", "· IN_REVIEW ·");
  for (const [p, role] of [
    [tech, "technical"],
    [biz, "business"],
  ]) {
    await go(p, edit(service));
    await decision(
      p,
      "Approve " + role + " review",
      "Revision 3 · " + role + " · Approved",
    );
  }
  await go(admin, edit(service));
  await decision(admin, "Publish", "· PUBLISHED ·");
  const oldPage = await visitor.request.get(root + service, {
    maxRedirects: 0,
  });
  assert.equal(oldPage.status(), 308);
  assert.equal(new URL(oldPage.headers().location, root).pathname, renamed);
  await go(visitor, renamed);
  assert.equal(
    new URL(
      await visitor
        .locator('link[rel="canonical"]')
        .first()
        .getAttribute("href"),
    ).pathname,
    renamed,
  );
  assert(
    (await (await visitor.request.get(root + "/sitemap.xml")).text()).includes(
      renamed,
    ),
  );
  await go(admin, edit(renamed));
  await decision(admin, "Unpublish", "· UNPUBLISHED ·");
  assert.equal((await visitor.request.get(root + renamed)).status(), 404);
  await go(admin, edit(renamed));
  await admin.locator('select[name="target"]').selectOption("3");
  await decision(admin, "Rollback", "Published 3");
  assert.equal((await visitor.request.get(root + renamed)).status(), 200);
  assert.equal(
    (
      await sql(
        "select 1 from enquiries where id=any($1) and details->>'sourcePath'=$2",
        [refs, service],
      )
    ).length,
    2,
  );
  console.log(
    "PASS AC04 service rename, canonical, redirect, sitemap, withdrawal and restore",
  );
  phase = "offboarding";
  await go(admin, "/admin/users");
  const deactivate = admin
    .locator("article")
    .filter({ hasText: "VSGH UAT employee-b" })
    .locator('form:has(input[value="staff"])');
  await field(deactivate, "active").uncheck();
  await submit(admin, deactivate);
  await go(B, detail);
  assert.equal(new URL(B.url()).pathname, "/admin/login");
  await go(admin, detail);
  assert.equal(await field(form(admin, "lead"), "employee").inputValue(), "");
  await update("QUALIFIED", "employee-a", "Cover for inactive employee");
  await go(admin, "/admin/customers");
  await submit(
    admin,
    admin
      .locator("article")
      .filter({ hasText: company })
      .locator('form:has(input[value="remove-member"])'),
  );
  await go(client, "/portal?tenant=" + org);
  assert(!(await client.locator("body").innerText()).includes(company));
  await admin.getByRole("link", { name: "Sign out" }).click();
  await admin.getByRole("button").first().click();
  await admin.waitForLoadState("load");
  await go(admin, detail);
  assert.equal(new URL(admin.url()).pathname, "/admin/login");
  console.log(
    "AC09–10 A/B/A/B/A, lead and ticket preservation, membership revocation and sign-out passed",
  );
} catch (e) {
  console.error(
    "Failed during",
    phase,
    e.message.slice(0, 500),
    e.stack
      .split("\n")
      .filter((x) => x.includes("owner-browser"))
      .slice(-2),
  );
  process.exitCode = 1;
} finally {
  clearInterval(timer);
  await browser.close();
  await db.end();
}
