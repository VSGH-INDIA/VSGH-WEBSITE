import { notice } from "@/workspaces/notices";
import { enabled } from "@/workspaces/registry";
import { databaseLimit } from "@/cms/enquiries";

import { createHash, randomUUID } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { Resend } from "resend";
import {
  ENQUIRY_TYPE_LABELS,
  type EnquiryType,
} from "@/content/contact-enquiry";
import type { ContactEnquiry } from "@/lib/contact-validation";

export {
  contactEnquirySchema,
  hasValidFormTiming,
  isSameSiteContactRequest,
  MAX_CONTACT_BODY_BYTES,
} from "@/lib/contact-validation";

type RateLimitResult =
  { ok: true } | { ok: false; reason: "limited" | "unconfigured" };

let rateLimiter: Ratelimit | null | undefined;

function getRateLimiter(): Ratelimit | null {
  if (rateLimiter !== undefined) return rateLimiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    rateLimiter = null;
    return rateLimiter;
  }
  rateLimiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(5, "10 m"),
    prefix: "vsgh-contact",
    analytics: false,
  });
  return rateLimiter;
}

function requestIp(request: Request): string {
  // Only trust a client address inserted by the configured ingress.
  const header =
    process.env.VERCEL === "1"
      ? "x-vercel-forwarded-for"
      : process.env.TRUSTED_CLIENT_IP_HEADER;
  return (
    (header && request.headers.get(header)?.split(",")[0]?.trim()) || "unknown"
  );
}

export async function rateLimitContact(
  request: Request,
): Promise<RateLimitResult> {
  const limiter = getRateLimiter();

  const key = createHash("sha256").update(requestIp(request)).digest("hex");
  if (!limiter) {
    if (
      !process.env.DATABASE_URL ||
      process.env.UPSTASH_REDIS_REST_URL ||
      process.env.UPSTASH_REDIS_REST_TOKEN
    )
      return { ok: false, reason: "unconfigured" };
    return (await databaseLimit(key))
      ? { ok: true }
      : { ok: false, reason: "limited" };
  }
  const result = await limiter.limit(key);
  return result.success ? { ok: true } : { ok: false, reason: "limited" };
}

export async function verifyTurnstile(
  token: string,
  request: Request,
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (Boolean(secret) !== Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY))
    return false;
  if (!secret) return true;
  if (!token) return false;
  const body = new URLSearchParams({
    secret,
    response: token,
    remoteip: requestIp(request),
  });
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body, cache: "no-store" },
    );
    const result = (await response.json()) as { success?: unknown };
    return result.success === true;
  } catch {
    return false;
  }
}

function cleanHeader(value: string): string {
  return value.replace(/[\r\n\u0000]/g, " ").trim();
}

import { configuration } from "./activation";
import type { Notification } from "@/cms/enquiries";
export function renderNotification(enquiry: ContactEnquiry, job: Notification) {
  const config = configuration();
  if (enabled()) return notice(enquiry, job);
  const category =
    job.kind === "TICKET"
      ? "Ticket update"
      : job.kind === "ASSIGNMENT"
        ? "Lead assigned"
        : ENQUIRY_TYPE_LABELS[enquiry.enquiryType as EnquiryType];
  const link =
    process.env.AUTH_URL +
    (job.kind === "TICKET" ? "/admin/support?id=" : "/admin/enquiries?id=") +
    job.reference;
  const reply =
    job.kind === "INTAKE" &&
    config.production &&
    process.env.ALLOW_CUSTOMER_REPLY === "true" &&
    /^[^\s@<>]+@[^\s@<>]+$/.test(enquiry.email) &&
    enquiry.email.toLowerCase() !== job.recipient.toLowerCase() &&
    enquiry.email.toLowerCase() !==
      process.env.CONTACT_FROM_EMAIL?.toLowerCase();
  return {
    from:
      "VSGH <" +
      (config.local
        ? "sender@example.invalid"
        : process.env.CONTACT_FROM_EMAIL) +
      ">",
    to: [job.recipient],
    ...(reply ? { replyTo: enquiry.email } : {}),
    subject: "[VSGH] " + cleanHeader(category) + " · " + job.reference,
    text: [
      category,
      job.title && cleanHeader(job.title),
      "Reference " + job.reference,
      "Sign in to review " + link,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
export async function deliverContactEnquiry(
  enquiry: ContactEnquiry,
  idempotencyKey: string,
  job: Notification,
) {
  const config = configuration();
  if (!config.mail || !job.recipient) return { ok: false };
  const { data, error } = await new Resend(
    process.env.RESEND_API_KEY,
  ).emails.send(renderNotification(enquiry, job), { idempotencyKey });
  return { ok: !error && !!data?.id, id: data?.id };
}
export function contactRequestId(): string {
  return randomUUID();
}

export function logContactEvent(input: {
  requestId: string;
  event: "accepted" | "rejected" | "delivery_failed";
  enquiryType?: EnquiryType;
  status: number;
  startedAt: number;
}) {
  console.info(
    JSON.stringify({
      event: `contact.${input.event}`,
      requestId: input.requestId,
      enquiryType: input.enquiryType,
      status: input.status,
      latencyMs: Date.now() - input.startedAt,
    }),
  );
}
