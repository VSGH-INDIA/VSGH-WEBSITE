import { z } from "zod";
import { normalizeGlobalProgrammePartner } from "@/content/global-programme-partners";
export const partnerSchema = z.strictObject({
  id: z.string().min(1).max(160),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  companyName: z.string().min(2).max(120),
  overview: z.string().max(1200),
  website: z.string().max(300),
  contact: z.strictObject({
    name: z.string().max(120).optional(),
    role: z.string().max(120).optional(),
    email: z.string().max(254),
    phone: z.string().max(40).optional(),
  }),
  locations: z
    .array(
      z.strictObject({
        label: z.string().max(80),
        address: z.string().max(400),
      }),
    )
    .max(6),
  services: z.array(z.string().max(180)).max(12),
  logo: z.strictObject({
    src: z.string().regex(/^(?:|\/media\/[a-f0-9-]{36})$/),
    altText: z.string().max(160),
    usage: z.literal("editorial"),
    approvalStatus: z.literal("approved"),
    visibility: z.literal("public"),
    decorative: z.literal(false),
    aspectRatio: z.literal("16/9"),
    cropMode: z.literal("contain"),
  }),
});
export function validatePartner(data: unknown) {
  const p = partnerSchema.parse(data);
  if (!normalizeGlobalProgrammePartner(p))
    throw Error(
      "Partner profile, public contacts and approved logo are required",
    );
  return p;
}
