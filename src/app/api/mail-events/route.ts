import { Resend } from "resend";
import { configuration } from "@/lib/activation";
import { recordDelivery } from "@/cms/enquiries";
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!configuration().mail || !secret)
    return new Response(null, { status: 404 });
  const headers = {
    id: req.headers.get("svix-id") || "",
    timestamp: req.headers.get("svix-timestamp") || "",
    signature: req.headers.get("svix-signature") || "",
  };
  let event;
  try {
    const payload = await req.text();
    if (payload.length > 262144) throw Error();
    event = new Resend(process.env.RESEND_API_KEY).webhooks.verify({
      headers,
      payload,
      webhookSecret: secret,
    });
  } catch {
    return new Response(null, { status: 400 });
  }
  if ("email_id" in event.data)
    await recordDelivery(
      headers.id,
      event.data.email_id,
      event.type,
      new Date(event.created_at),
    );
  return new Response(null, { status: 204 });
}
