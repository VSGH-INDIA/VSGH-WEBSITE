import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../../src/db/connect";
import { dispatch } from "../../src/cms/enquiries";
import { deliverContactEnquiry } from "../../src/lib/contact-enquiry";
async function run() {
  const origin =
    process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://127.0.0.1:4186";
  if (
    new URL(origin).hostname !== "127.0.0.1" ||
    new URL(process.env.DATABASE_URL!).hostname !== "127.0.0.1" ||
    process.env.RESEND_API_KEY
  )
    throw Error("Use isolated local services without an email provider");
  const details = {
    name: "Fixture Contact",
    organization: "QA sample",
    email: "qa@example.invalid",
    enquiryType: "network-rfq",
    message: "Request a fixture network site assessment.",
    consent: true,
    formStartedAt: Date.now() - 3000,
    requestKey: randomUUID(),
  };
  const post = (data: unknown, source = origin) =>
    fetch(origin + "/api/contact", {
      method: "POST",
      headers: { origin: source, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await post(details, "https://example.invalid")).status, 403);
  assert.equal((await post({ ...details, website: "supplied" })).status, 400);
  assert.equal(
    (await post({ ...details, message: "a".repeat(18000) })).status,
    413,
  );
  const db = database();
  assert.equal(process.env.VSGH_SYNTHETIC_PARTNER, "1");
  assert(new URL(process.env.DATABASE_URL!).pathname.endsWith("_v2"));
  // A post-insert failure must roll back the lead and notification together.
  await db.query(
    "create function uat_fail_receipt() returns trigger language plpgsql as $$begin raise exception 'simulated failure';end$$;create trigger uat_no_receipt before insert on enquiry_events for each row execute function uat_fail_receipt()",
  );
  try {
    const offline = await post(details);
    assert.equal(offline.status, 503);
    assert(!(await offline.json()).reference);
    assert.equal(
      (
        await db.query("select 1 from enquiries where request_key=$1", [
          details.requestKey,
        ])
      ).rowCount,
      0,
    );
  } finally {
    await db.query(
      "drop trigger uat_no_receipt on enquiry_events;drop function uat_fail_receipt()",
    );
  }
  const first = await post(details);
  assert.equal(first.status, 201);
  const { reference } = await first.json();
  assert.equal((await (await post(details)).json()).reference, reference);
  assert.equal(
    (
      await db.query("SELECT count(*)::int n FROM enquiries WHERE id=$1", [
        reference,
      ])
    ).rows[0].n,
    1,
  );
  assert.equal(
    (
      await db.query("SELECT state FROM outbox WHERE enquiry_id=$1", [
        reference,
      ])
    ).rows[0].state,
    "PENDING",
  );
  await dispatch(deliverContactEnquiry);
  const persisted = await db.query(
    "SELECT state FROM outbox WHERE enquiry_id=$1",
    [reference],
  );
  assert.equal(persisted.rows[0].state, "PENDING");
  assert.equal(
    (
      await post({
        ...details,
        message: "Changed request content without a fresh key.",
      })
    ).status,
    409,
  );
  for (let i = 0; i < 5; i++) {
    const r = await post(details);
    if (i === 4) assert.equal(r.status, 429);
  }
  assert.equal(
    (
      await fetch(origin + "/admin/export", {
        method: "POST",
        headers: { origin },
      })
    ).status,
    403,
  );
  assert.equal(
    (await fetch(origin + "/admin/media-preview/" + randomUUID())).status,
    403,
  );
  assert.equal(
    (await fetch(origin + "/portal/documents/" + randomUUID())).status,
    404,
  );
  console.log(
    "PASS enquiry origin, input, byte limit, receipt, idempotency, queue, provider unavailable, throttling, private export, media and portal access.",
  );
}
run().finally(() => database().end());
