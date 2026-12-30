import pg from "pg";
import { createServer, request } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { once } from "node:events";
import { createHash, randomBytes } from "node:crypto";
import { port, mailUsers, accounts, origin, issuer, home } from "./config.mjs";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const page = (
  title,
  body,
) => `<!doctype html><html lang="en"><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>${title} · VSGH local</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6f9;color:#122b44;font:16px/1.55 system-ui,sans-serif}header{background:#0e2339;color:#fff;border-bottom:4px solid #31bea2}nav,main{margin:auto;max-width:1080px;padding:22px 5vw}nav{display:flex;gap:1.15rem;align-items:center;flex-wrap:wrap}nav strong{margin-right:auto;letter-spacing:.08em}nav a{color:#fff}a{color:#12598f;text-underline-offset:4px}h1{font-size:clamp(2rem,5vw,3rem);letter-spacing:-.04em;line-height:1.1;margin-bottom:12px}h2{font-size:1.08rem;margin:0 0 6px}p{max-width:74ch;margin-top:0}article,button{padding:20px 24px;background:white;border:1px solid #c7d6e3;border-radius:10px;margin:0 0 12px;color:inherit;overflow-wrap:anywhere}article:target{border-color:#13725f}button{font:inherit;text-align:left;cursor:pointer;margin:0}button:hover,button:focus-visible{background:#e1f3f1;border-color:#107663}button b,button span{display:block}button:first-of-type{background:#163c62;color:white}button:first-of-type span{color:white}button span,small{color:#476278}form,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr));gap:12px}small{font-size:.83rem}summary{cursor:pointer;font-weight:620;margin:10px 0}img{display:block;width:100%;border:1px solid #ccd8df;margin:14px 0}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}article p:last-child{margin-bottom:0}strong.num{font-size:.8rem;letter-spacing:.09em;color:#107663}main{padding-bottom:70px}
</style><header><nav><strong>VSGH &nbsp; / &nbsp; LOCAL 2.2</strong><a href="/demo">Walkthrough</a><a href="/admin">CMS</a><a href="/mail">Mail</a><a href="/demo/inbox">Capture</a><a href="/portal">Portal</a><a href="/">Website</a></nav></header><main><h1>${title}</h1>${body}</main></html>`;
const steps = [
  [
    "Sign in as the owner",
    "/admin/login",
    "Choose Continue with company sign-in, then VSGH single sign-on. Pick Leela Rao. This Mac uses simulated MFA. Use only fictional data.",
  ],
  [
    "Edit the homepage",
    "/admin/edit?path=%2F",
    "Change Summary, save a draft, then preview at mobile and tablet widths. Check the public homepage in a separate tab. It still has the old text.",
  ],
  [
    "Replace the hero",
    "/admin/media",
    "Upload a different image under 850 KB with rights and alt text. Sign out and sign in as Ravi to approve the derivative. As Leela, select it under Image, change Alt and Save. You can also use the rehearsal image already approved in Media.",
  ],
  [
    "Create a networking service",
    "/admin/services?create=1#new-service",
    "Try Office Network Setup with slug office-network-setup. Add scope, deliverables and exclusions. Open the new draft, choose an image, supply alt text, save and submit.",
  ],
  [
    "Review, publish and feature",
    "/admin/content?state=IN_REVIEW",
    "Sign in as Vikram, open the submitted revision and approve technical review. Repeat as Meera for business review. Leela confirms and publishes. Add the service to Featured on the homepage. Save, submit, repeat both reviews and publish.",
  ],
  [
    "Submit a survey and quotation",
    "/it-solutions",
    "Open your service as a visitor. Request a Site Survey, then Request a Quote. Use visitor@example.invalid and fictional company details. Record the two different references.",
  ],
  [
    "Inspect local notifications",
    "/demo/inbox",
    "Close the admin tab. Open the inbox and refresh after a few seconds. Match the references and service. Open the secure link in a message. This capture never leaves your Mac and cannot send a reply.",
  ],
  [
    "Assign and reassign an enquiry",
    "/admin/enquiries",
    "Open the survey, choose ASSIGNED, select Ananya, set a follow-up, add an internal note and save. Change to CONTACTED and reassign to Kabir with a reason. Check the activity history.",
  ],
  [
    "Convert the qualified lead",
    "/admin/enquiries",
    "Move the assigned enquiry to QUALIFIED. Select Orchid Looms, set the project owner, title, scope and next step, then Create project. Open Projects and add a milestone.",
  ],
  [
    "Handle a support ticket",
    "/admin/support",
    "Sign out, open Portal and sign in as Nisha. Open a ticket. Return as Leela to Support. Assign it, record an internal note, then choose a customer reply and resolve it. Verify the reply as Nisha.",
  ],
  [
    "Restore a homepage release",
    "/admin/edit?path=%2F#history",
    "As Leela, preview an earlier release. Exit preview, reopen the homepage editor, choose the previously released revision, confirm and select Rollback. Check the website and return to the newer release if desired.",
  ],
  [
    "Sign out and check access",
    "/api/auth/signout",
    "Confirm sign-out. Reopen the CMS and check that a private link asks you to sign in. Record any steps that needed help. Only you can accept this walkthrough.",
  ],
];
const guide = async () => {
  const shots = await readdir(join(home, "tour")).catch(() => []);
  return page(
    "Owner walkthrough · 2.2",
    `<article><h2>Start with the changed workflows</h2><p>Use the three separate owner accounts, Leela, Daya and Farah. Open <a href="/admin/access-requests">CMS access</a> or <a href="/mail/admin">mail administration</a> to review grants. Test <a href="/admin/signup">CMS signup</a> with joiner@example.invalid and <a href="/mail/signup">Mail signup</a> with applicant@example.invalid. Sign in as the corresponding applicant to verify, approve from an owner session, then sign in again.</p><p>Try <a href="/mail/inbox?box=sales">Sales</a> → Wireless coverage for the warehouse → Reply. Check the <a href="/demo/inbox">capture</a> and follow Open enquiry. Compare Pia (Sales), Asha (Careers) and Kiran (CMS). Use fictional information only. Your three owner seats can manage every inbox.</p></article><p>Keep this guide open. Each task opens a new tab. Save changes before switching roles. All tabs in one browser profile share the active account.</p><p><a href="/api/auth/signout" target="_blank">Sign out to change role</a> &nbsp; · &nbsp; <a href="/admin/login" target="_blank">Staff login</a> &nbsp; · &nbsp; <a href="/portal" target="_blank">Customer login</a></p>
 <details><summary>Demo accounts and responsibilities</summary>${Object.values({
   ...accounts,
   ...mailUsers,
 })
   .map(([name, role]) => esc(name + " · " + role))
   .join("<br>")}</details>
 ${steps.map(([title, path, copy], i) => `<article id="step-${i + 1}"><strong class="num">STEP ${String(i + 1).padStart(2, "0")} / 12</strong><h2><a href="${path}" target="_blank" rel="noopener">${title}</a></h2><p>${copy}</p>${shots.includes(i + 1 + ".jpg") ? `<details><summary>View the completed rehearsal step</summary><a target="_blank" href="/demo/tour/${i + 1}.jpg"><img loading="lazy" src="/demo/tour/${i + 1}.jpg" alt="${title} in the local browser rehearsal"></a></details>` : ""}</article>`).join("")}`,
  );
};
async function inbox(dir, pool) {
  const delivered = (
    await pool.query(
      "select sender,recipient,subject,body,created_at from local_delivery order by created_at desc limit 100",
    )
  ).rows;

  const files = await Promise.all(
    (await readdir(dir))
      .filter((n) => /^[a-f0-9-]{36}\.json$/.test(n))
      .map(async (n) => ({
        file: join(dir, n),
        date: (await stat(join(dir, n))).mtime,
      })),
  );
  files.sort((a, b) => b.date - a.date);
  const cards = await Promise.all(
    files.map(async ({ file, date }) => {
      const mail = JSON.parse(await readFile(file, "utf8"));
      const url = mail.text.split("Sign in to review ").pop();
      if (
        !url.startsWith(origin + "/admin/") &&
        !url.startsWith(origin + "/mail/")
      )
        return (
          "<article><small>" +
          esc(mail.from) +
          " → " +
          esc(mail.to[0]) +
          " · Reply to " +
          esc(mail.replyTo) +
          "</small><h2>" +
          esc(mail.subject) +
          "</h2><pre>" +
          esc(mail.text) +
          "</pre></article>"
        );
      return `<article><small>${esc(date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))} IST · ${esc(mail.from)} → ${esc(mail.to[0])} · Reply to ${esc(mail.replyTo || "team")}</small><h2>${esc(mail.subject)}</h2><pre>${esc(mail.text.split("Sign in to review ")[0].trim())}</pre><a href="${esc(url)}">Open in CMS</a></article>`;
    }),
  );
  return page(
    "Captured notifications",
    `<p>${files.length} automated messages · ${delivered.length} recent human deliveries · No external delivery. <a href="/demo/inbox">Refresh inbox</a></p>${delivered.map((x) => `<article><small>${esc(x.sender)} → ${esc(x.recipient)}</small><h2>${esc(x.subject)}</h2><pre>${esc(x.body)}</pre></article>`).join("")}${cards.join("") || "<p>Waiting for the first worker cycle.</p>"}`,
  );
}
function proxy(req, res) {
  const headers = {
    ...req.headers,
    host: new URL(origin).host,
    "x-forwarded-host": new URL(origin).host,
    "x-forwarded-proto": "http",
  };
  delete headers.forwarded;
  const upstream = request(
    {
      host: "127.0.0.1",
      port: port + 1,
      path: req.url,
      method: req.method,
      headers,
    },
    (r) => {
      res.writeHead(r.statusCode, {
        ...r.headers,
        "x-robots-tag": "noindex, nofollow",
      });
      r.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(503);
    res.end("Local website is starting.");
  });
  req.pipe(upstream);
}
export async function serve({ provider, Events, access, env }) {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 });
  pool.on("error", () => {});
  const chosen = new WeakMap(),
    grants = new Map(),
    used = new WeakMap();
  const callback =
    origin +
    "/api/auth/callback/vsgh-" +
    createHash("sha256").update(issuer).digest("hex").slice(0, 16);
  const service = provider.service;
  service.on(Events.BeforeWellKnownOpenIdConfiguration, (r) => {
    r.body.authorization_endpoint = origin + "/demo/authorize";
    r.body.grant_types_supported = ["authorization_code"];
  });
  service.on(Events.BeforeRequestRouting, (res, req) => {
    if (req.url.startsWith("/authorize") && !chosen.has(req)) {
      res.writeHead(403);
      res.end();
    }
  });
  service.on(Events.BeforeAuthorizeRedirect, ({ url }, req) => {
    const code = url.searchParams.get("code");
    if (!chosen.has(req) || !code) throw Error("Unpaired login");
    grants.set(code, chosen.get(req));
    setTimeout(() => grants.delete(code), 60000).unref();
  });
  service.on(Events.BeforeTokenSigning, (token, req) => {
    const b = req.body;
    if (!used.has(req)) {
      const subject = grants.get(b.code);
      if (
        !subject ||
        !b.code_verifier ||
        b.redirect_uri !== callback ||
        b.grant_type !== "authorization_code" ||
        req.headers.authorization !==
          "Basic " +
            Buffer.from(
              env.OIDC_CLIENT_ID + ":" + env.OIDC_CLIENT_SECRET,
            ).toString("base64")
      )
        throw Error("Invalid demo grant");
      grants.delete(b.code);
      used.set(req, subject);
    }
    const subject = used.get(req);
    Object.assign(token.payload, {
      sub: subject,
      name: { ...accounts, ...mailUsers }[subject][0],
      email: subject + "@example.invalid",
      email_verified: true,
      amr: ["pwd", "mfa"],
    });
  });
  const cookie = randomBytes(32).toString("hex");
  const web = createServer(async (req, res) => {
    const deny = () => {
      res.writeHead(403);
      res.end("Access denied");
    };
    try {
      if (
        req.headers.host !== new URL(origin).host ||
        !req.url.startsWith("/") ||
        req.url.startsWith("//")
      )
        return deny();
      const u = new URL(req.url, origin),
        q = u.searchParams;
      if (u.origin !== origin) return deny();
      if (u.pathname !== "/demo" && !u.pathname.startsWith("/demo/"))
        return proxy(req, res);
      res.setHeader("cache-control", "private, no-store");
      res.setHeader(
        "content-security-policy",
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      );
      res.setHeader("referrer-policy", "same-origin");
      res.setHeader("content-type", "text/html; charset=utf-8");
      const body = async () => {
        let data = "";
        for await (const part of req) {
          data += part;
          if (data.length > 2048) throw Error("Invalid body");
        }
        return new URLSearchParams(data);
      };
      if (u.pathname === "/demo/pair" && req.method === "POST") {
        if ((await body()).get("key") !== access) return deny();
        res.setHeader(
          "Set-Cookie",
          "vsgh22-demo=" + cookie + "; HttpOnly; SameSite=Lax; Path=/demo",
        );
        res.writeHead(303, { location: "/admin/login" });
        return res.end();
      }
      if (
        !req.headers.cookie?.split(/;\s*/).includes("vsgh22-demo=" + cookie)
      ) {
        res.statusCode = 403;
        return res.end(
          page(
            "Pair this browser",
            "<p>Open the private Open VSGH.html file on this Mac, or run <code>npm run demo:open</code> in the project. Never share the pairing file.</p>",
          ),
        );
      }
      if (u.pathname === "/demo/authorize") {
        if (
          q.get("redirect_uri") !== callback ||
          q.get("client_id") !== env.OIDC_CLIENT_ID ||
          !q.get("nonce") ||
          !q.get("state") ||
          !q.get("code_challenge") ||
          q.get("code_challenge_method") !== "S256" ||
          q.get("response_type") !== "code"
        )
          return deny();
        if (req.method === "GET") {
          const portal = decodeURIComponent(req.headers.cookie ?? "").includes(
            "callback-url=" + origin + "/portal",
          );
          return res.end(
            page(
              "Choose a demo account",
              `<p>Simulated MFA on this Mac only. Use the staff login for CMS roles and the portal login for customer roles.</p><form method="post">${Object.entries(
                portal ? accounts : { ...accounts, ...mailUsers },
              )
                .filter(([, a]) =>
                  portal
                    ? !a[2]
                    : !!a[2] || Object.values(mailUsers).includes(a),
                )
                .map(
                  ([sub, [name, role]]) =>
                    `<button name="subject" value="${sub}"><b>${esc(name)}</b><span>${esc(role)}</span></button>`,
                )
                .join(
                  "",
                )}</form><p><br><a href="/admin/login">Staff sign-in</a> · <a href="/portal">Customer sign-in</a></p>`,
            ),
          );
        }
        if (req.method !== "POST" || req.headers.origin !== origin)
          return deny();
        const subject = (await body()).get("subject");
        if (!Object.hasOwn({ ...accounts, ...mailUsers }, subject))
          return deny();
        chosen.set(req, subject);
        req.method = "GET";
        req.url = "/authorize" + u.search;
        return service.requestHandler(req, res);
      }
      if (req.method !== "GET") return deny();
      if (u.pathname === "/demo") return res.end(await guide());
      if (u.pathname === "/demo/inbox") {
        const token = req.headers.cookie
          ?.split(/;\s*/)
          .find((s) => s.startsWith("vsgh22.session-token="))
          ?.split("=")[1];
        if (
          !token ||
          !(
            await pool.query(
              `select 1 from sessions s join accounts a on a."userId"=s."userId" join principals p on p.subject=a."providerAccountId" join owner_seats o on o.principal=p.id where s."sessionToken"=$1 and s.expires>now() and p.issuer=$2 and a.provider=$3 and p.enabled and not o.suspended`,
              [
                token,
                issuer,
                "vsgh-" +
                  createHash("sha256")
                    .update(issuer)
                    .digest("hex")
                    .slice(0, 16),
              ],
            )
          ).rowCount
        ) {
          res.statusCode = 403;
          return res.end(
            page(
              "Owner sign-in required",
              '<p>Sign in with one of the three local owner identities to inspect delivery.</p><a href="/admin/login">Staff sign-in</a>',
            ),
          );
        }
        return res.end(await inbox(env.LOCAL_CAPTURE_DIRECTORY, pool));
      }
      if (/^\/demo\/tour\/(?:[1-9]|1[0-2])\.jpg$/.test(u.pathname)) {
        res.setHeader("content-type", "image/jpeg");
        return res.end(
          await readFile(join(home, "tour", u.pathname.split("/").pop())),
        );
      }
      res.writeHead(404);
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end(
        "Unable to complete that local request. Start again from the demo guide.",
      );
    }
  });
  web.on("close", () => void pool.end());
  web.listen(port, "127.0.0.1");
  await once(web, "listening");
  return web;
}
