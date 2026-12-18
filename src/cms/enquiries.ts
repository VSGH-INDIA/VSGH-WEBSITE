import { createHash, randomUUID } from "node:crypto";
import type { ContactEnquiry } from "@/lib/contact-validation";
import { database, transaction } from "@/db/connect";
export class DuplicateConflict extends Error {}
export async function receive(input: ContactEnquiry) {
  const { requestKey, website, turnstileToken, formStartedAt, ...details } =
    input;
  void website;
  void turnstileToken;
  void formStartedAt;
  const hash = createHash("sha256")
      .update(JSON.stringify(details))
      .digest("hex"),
    key = requestKey ?? randomUUID();
  return transaction(async (c) => {
    const inserted = await c.query(
      "INSERT INTO enquiries(request_key,hash,category,details,notice) VALUES($1,$2,$3,$4,'business-enquiry-v2') ON CONFLICT(request_key) DO NOTHING RETURNING id",
      [key, hash, input.enquiryType, details],
    );
    if (!inserted.rowCount) {
      const existing = await c.query(
        "SELECT id,hash FROM enquiries WHERE request_key=$1",
        [key],
      );
      if (existing.rows[0]?.hash !== hash) throw new DuplicateConflict();
      return existing.rows[0].id as string;
    }
    const id = inserted.rows[0].id;
    await c.query("INSERT INTO outbox(enquiry_id) VALUES($1)", [id]);
    await c.query(
      "INSERT INTO enquiry_events(enquiry_id,actor,action) VALUES($1,'public','RECEIVED')",
      [id],
    );
    return id as string;
  });
}
export async function databaseLimit(key: string) {
  const {
    rows: [r],
  } = await database().query(
    "INSERT INTO rate_windows(key,started,count) VALUES($1,now(),1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_windows.started<now()-interval '10 minutes' THEN 1 ELSE rate_windows.count+1 END,started=CASE WHEN rate_windows.started<now()-interval '10 minutes' THEN now() ELSE rate_windows.started END RETURNING count",
    [key],
  );
  return r.count <= 5;
}
export async function dispatch(
  send: (input: ContactEnquiry, id: string) => Promise<{ ok: boolean }>,
) {
  const lease = randomUUID(),
    db = database();
  const {
    rows: [item],
  } = await db.query(
    `WITH due AS (SELECT id FROM outbox WHERE state IN ('PENDING','SENDING') AND next_attempt<=now() ORDER BY next_attempt FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE outbox o SET state='SENDING',lease=$1,attempts=attempts+1,next_attempt=now()+interval '3 minutes' FROM due WHERE o.id=due.id RETURNING o.*`,
    [lease],
  );
  if (!item) return "EMPTY";
  const expired = Date.now() - item.created_at.getTime() > 23 * 3600_000;
  let accepted = false;
  if (!expired) {
    try {
      const {
        rows: [r],
      } = await db.query("SELECT details FROM enquiries WHERE id=$1", [
        item.enquiry_id,
      ]);
      accepted = (await send(r.details, item.id)).ok;
    } catch {
      /* durable retry */
    }
  }
  const state = accepted
    ? "DELIVERED"
    : expired || item.attempts >= 8
      ? "FAILED"
      : "PENDING";
  return transaction(async (c) => {
    const r = await c.query(
      "UPDATE outbox SET state=$1,lease=null,next_attempt=now()+$2*interval '1 minute' WHERE id=$3 AND lease=$4",
      [state, Math.min(120, 2 ** item.attempts), item.id, lease],
    );
    if (!r.rowCount) return "LEASE_EXPIRED";
    await c.query(
      "INSERT INTO enquiry_events(enquiry_id,actor,action) VALUES($1,'notification-worker',$2)",
      [item.enquiry_id, state],
    );
    return state;
  });
}
