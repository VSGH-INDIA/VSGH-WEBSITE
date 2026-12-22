import { z } from "zod";
import { ENQUIRY_TYPES } from "@/content/contact-enquiry";

export const MAX_CONTACT_BODY_BYTES = 16_384;
const MIN_FORM_AGE_MS = 800;
const MAX_FORM_AGE_MS = 86_400_000;
const PARTNER_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const contactEnquirySchema = z
  .object({
    sourcePath: z
      .string()
      .regex(/^\/(?:it-solutions|industries)\/[a-z0-9-]+$/)
      .max(150)
      .optional(),
    requestKey: z.string().uuid().optional(),
    project: z
      .strictObject({
        city: z.string().max(100),
        phone: z.string().max(40),
        facility: z.enum([
          "",
          "Office",
          "Manufacturing",
          "Healthcare",
          "Education",
          "Logistics",
          "Engineering",
          "Other",
        ]),
        service: z.string().max(100),
        scale: z.enum(["", "1–25", "26–100", "101–500", "501+"]),
        sites: z.enum(["", "Single site", "Multiple sites"]),
        installation: z.enum(["", "New installation", "Existing installation"]),
        timeline: z.string().max(100),
      })
      .optional(),
    name: z.string().trim().min(2).max(100),
    organization: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    country: z.string().trim().max(80).optional().default(""),
    enquiryType: z.enum(ENQUIRY_TYPES),
    partner: z
      .string()
      .trim()
      .max(96)
      .refine((value) => !value || PARTNER_SLUG.test(value), {
        message: "Partner context must be a lowercase hyphenated identifier.",
      })
      .optional()
      .default(""),
    message: z.string().trim().min(20).max(4_000),
    consent: z.literal(true),
    website: z.string().max(0).optional().default(""),
    formStartedAt: z.number().int().positive(),
    turnstileToken: z.string().trim().max(4_096).optional().default(""),
  })
  .strict();

export type ContactEnquiry = z.infer<typeof contactEnquirySchema>;

export function isSameSiteContactRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const requestUrl = new URL(request.url);
    const trusted = process.env.AUTH_URL
      ? new URL(process.env.AUTH_URL)
      : requestUrl;
    return (
      origin === trusted.origin &&
      (!request.headers.has("host") ||
        request.headers.get("host") === trusted.host)
    );
  } catch {
    return false;
  }
}

export function hasValidFormTiming(formStartedAt: number): boolean {
  const age = Date.now() - formStartedAt;
  return age >= MIN_FORM_AGE_MS && age <= MAX_FORM_AGE_MS;
}
