import { intakeReady } from "@/lib/activation";
import { receive, DuplicateConflict } from "@/cms/enquiries";
import { NextResponse } from "next/server";
import {
  contactEnquirySchema,
  contactRequestId,
  hasValidFormTiming,
  isSameSiteContactRequest,
  logContactEvent,
  MAX_CONTACT_BODY_BYTES,
  rateLimitContact,
  verifyTurnstile,
} from "@/lib/contact-enquiry";

export const runtime = "nodejs";

function response(
  body: {
    ok: boolean;
    error?: string;
    reference?: string;
    status?: "RECEIVED";
  },
  status: number,
  requestId: string,
) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
  });
}

export function GET() {
  return NextResponse.json({ ok: false }, { status: 405 });
}

export async function POST(request: Request) {
  const requestId = contactRequestId();
  if (!(await intakeReady()))
    return response(
      {
        ok: false,
        error:
          "Online enquiries are unavailable. Please use the office addresses on our contact page.",
      },
      503,
      requestId,
    );
  const startedAt = Date.now();
  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_CONTACT_BODY_BYTES
  ) {
    logContactEvent({ requestId, event: "rejected", status: 413, startedAt });
    return response(
      { ok: false, error: "Request is too large." },
      413,
      requestId,
    );
  }
  if (!isSameSiteContactRequest(request)) {
    logContactEvent({ requestId, event: "rejected", status: 403, startedAt });
    return response(
      { ok: false, error: "Unable to submit this enquiry." },
      403,
      requestId,
    );
  }
  let raw: string;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw Error();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > MAX_CONTACT_BODY_BYTES) {
        await reader.cancel();
        return response(
          { ok: false, error: "Request is too large." },
          413,
          requestId,
        );
      }
      chunks.push(part.value);
    }
    raw = Buffer.concat(chunks).toString("utf8");
  } catch {
    logContactEvent({ requestId, event: "rejected", status: 400, startedAt });
    return response(
      { ok: false, error: "Unable to read this enquiry." },
      400,
      requestId,
    );
  }
  if (raw.length > MAX_CONTACT_BODY_BYTES) {
    logContactEvent({ requestId, event: "rejected", status: 413, startedAt });
    return response(
      { ok: false, error: "Request is too large." },
      413,
      requestId,
    );
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw) as unknown;
  } catch {
    logContactEvent({ requestId, event: "rejected", status: 400, startedAt });
    return response(
      { ok: false, error: "Please check the form and try again." },
      400,
      requestId,
    );
  }
  const parsed = contactEnquirySchema.safeParse(payload);
  if (
    !parsed.success ||
    !hasValidFormTiming(parsed.data.formStartedAt) ||
    parsed.data.website
  ) {
    logContactEvent({ requestId, event: "rejected", status: 400, startedAt });
    return response(
      { ok: false, error: "Please check the form and try again." },
      400,
      requestId,
    );
  }
  const rateLimit = await rateLimitContact(request).catch(() => ({
    ok: false as const,
    reason: "unconfigured" as const,
  }));
  if (!rateLimit.ok) {
    const status = rateLimit.reason === "limited" ? 429 : 503;
    logContactEvent({
      requestId,
      event: "rejected",
      enquiryType: parsed.data.enquiryType,
      status,
      startedAt,
    });
    return response(
      {
        ok: false,
        error:
          rateLimit.reason === "limited"
            ? "Too many requests. Please try again later."
            : "Enquiries are not configured yet.",
      },
      status,
      requestId,
    );
  }
  if (!(await verifyTurnstile(parsed.data.turnstileToken, request))) {
    logContactEvent({
      requestId,
      event: "rejected",
      enquiryType: parsed.data.enquiryType,
      status: 400,
      startedAt,
    });
    return response(
      { ok: false, error: "Please check the form and try again." },
      400,
      requestId,
    );
  }
  try {
    const reference = await receive(parsed.data);
    logContactEvent({
      requestId,
      event: "accepted",
      enquiryType: parsed.data.enquiryType,
      status: 201,
      startedAt,
    });
    return response(
      { ok: true, reference, status: "RECEIVED" },
      201,
      requestId,
    );
  } catch (error) {
    return response(
      {
        ok: false,
        error:
          error instanceof DuplicateConflict
            ? "This request reference was already used."
            : "Unable to record this enquiry. Please retry.",
      },
      error instanceof DuplicateConflict ? 409 : 503,
      requestId,
    );
  }
}
