import { afterEach, it, expect, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { Webhook } from "standardwebhooks";
import { configuration } from "./activation";
import { POST } from "@/app/api/mail-events/route";
import { authorized } from "@/cms/worker";
vi.mock("@/cms/enquiries", () => ({ recordDelivery: vi.fn() }));
import { recordDelivery } from "@/cms/enquiries";
const stub = (settings: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(settings)) vi.stubEnv(k, v);
};
const sandbox = "https://uat.example.invalid";
const production = () =>
  stub({
    VERCEL: "1",
    VERCEL_ENV: "production",
    VSGH_ENV: "production",
    VSGH_PUBLIC_RELEASE_20261218: undefined,
    AUTH_URL: "https://vsghindia.com",
    AUTH_SECRET: randomBytes(32).toString("hex"),
    DATABASE_URL: "postgres://db.invalid/example",
    OIDC_ISSUER: "https://id.example.invalid",
    OIDC_CLIENT_ID: "test",
    OIDC_CLIENT_SECRET: randomUUID(),
    INTAKE_ENABLED: "true",
    PRIVACY_APPROVED: "true",
    CONTACT_EMAIL_PROVIDER: "resend",
    CONTACT_FROM_EMAIL: "sender-test@vsghindia.com",
    CONTACT_TO_EMAIL: "example-test@vsghindia.com",
    VERIFIED_PUBLIC_INBOX: "example-test@vsghindia.com",
    INBOX_RECEIPT_VERIFIED: "true",
    RESEND_API_KEY: randomUUID(),
    RESEND_WEBHOOK_SECRET: "whsec_" + randomBytes(32).toString("base64"),
    CRON_SECRET: randomBytes(32).toString("hex"),
    PORTAL_ENABLED: "true",
  });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("snapshot closes all write paths even with active configuration", () => {
  production();
  stub({ VSGH_PUBLIC_RELEASE_20261218: "pinned" });
  expect(configuration()).toMatchObject({
    mode: "snapshot",
    identity: false,
    portal: false,
    intake: false,
    mail: false,
    address: "example-test@vsghindia.com",
  });
  stub({ INBOX_RECEIPT_VERIFIED: "false" });
  expect(configuration().address).toBeUndefined();
});
it("keeps portal and intake independent, checks challenge pairs and routing", () => {
  production();
  expect(configuration().intake).toBe(true);
  stub({ PORTAL_ENABLED: "false" });
  expect(configuration()).toMatchObject({ intake: true, portal: false });
  stub({ TURNSTILE_SECRET_KEY: randomUUID() });
  expect(configuration().intake).toBe(false);
  stub({
    TURNSTILE_SECRET_KEY: undefined,
    CONTACT_TO_EMAIL: "other@example.invalid",
  });
  expect(configuration().mail).toBe(false);
});
it("does not route preview notifications to production or allow a loopback issuer", () => {
  production();
  stub({ VERCEL_ENV: "preview" });
  expect(configuration().mail).toBe(false);
  stub({
    VSGH_ENV: "staging",
    STAGING_ORIGIN: sandbox,
    AUTH_URL: sandbox,
    STAGING_RECIPIENT: "example-test@vsghindia.com",
  });
  expect(configuration().mail).toBe(false);
  stub({
    STAGING_RECIPIENT: "capture@example.invalid",
    CONTACT_TO_EMAIL: "capture@example.invalid",
  });
  expect(configuration().intake).toBe(true);
  stub({ OIDC_ISSUER: "https://localhost:1234" });
  expect(configuration().identity).toBe(false);
});
it("rejects an invalid worker credential and tampered or stale webhook, accepts signed bytes", async () => {
  production();
  expect(authorized(new Request(sandbox))).toBe(false);
  expect(
    authorized(
      new Request(sandbox, {
        headers: { authorization: "Bearer " + process.env.CRON_SECRET },
      }),
    ),
  ).toBe(true);
  const id = randomUUID(),
    provider = randomUUID(),
    body = JSON.stringify({
      type: "email.delivered",
      created_at: new Date().toISOString(),
      data: { email_id: provider },
    });
  const send = (time: Date, raw = body) =>
    POST(
      new Request(sandbox, {
        method: "POST",
        headers: {
          "svix-id": id,
          "svix-timestamp": String(Math.floor(time.getTime() / 1000)),
          "svix-signature": new Webhook(
            process.env.RESEND_WEBHOOK_SECRET!,
          ).sign(id, time, body),
        },
        body: raw,
      }),
    );
  expect((await send(new Date(), body + " ")).status).toBe(400);
  expect((await send(new Date(0))).status).toBe(400);
  expect((await send(new Date())).status).toBe(204);
  expect(recordDelivery).toHaveBeenCalledTimes(1);
  expect(recordDelivery).toHaveBeenCalledWith(
    id,
    provider,
    "email.delivered",
    expect.any(Date),
  );
});
