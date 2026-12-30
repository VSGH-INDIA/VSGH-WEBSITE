import { z } from "zod";

import { blocks } from "./blocks";
const copy = z.string().trim().min(1).max(2400);
const title = z.string().trim().min(2).max(140);
export const categories = [
  "homepage",
  "division",
  "service",
  "industry",
  "project",
  "landing",
] as const;
export const readiness = [
  "AVAILABLE",
  "ENQUIRY_ONLY",
  "PLANNED",
  "UNAVAILABLE",
] as const;
export const contentSchema = z
  .strictObject({
    focusX: z.number().min(0).max(100).optional(),
    focusY: z.number().min(0).max(100).optional(),
    industryPaths: z
      .array(z.string().regex(/^\/industries\/[a-z0-9-]+$/))
      .max(16)
      .optional(),
    expiresOn: z.union([z.literal(""), z.iso.date()]).optional(),
    home: z
      .strictObject({
        intro: title,
        primaryLabel: title,
        secondaryLabel: title,
        secondaryPath: z.string().regex(/^\/[a-z0-9/-]*$/),
        serviceHeading: title,
        industryHeading: title,
        processHeading: title,
        steps: z.array(title).min(1).max(15),
        explorerHeading: title,
        explorerIntro: copy,
        connections: z
          .array(
            z.strictObject({
              label: title,
              body: copy,
              servicePath: z.string().regex(/^\/it-solutions\/[a-z0-9-]+$/),
            }),
          )
          .min(1)
          .max(15),
        divisionHeading: title,
        divisionSummary: copy,
        divisions: z
          .array(
            z.strictObject({
              label: title,
              href: z.string().regex(/^\/[a-z0-9/-]*$/),
            }),
          )
          .min(1)
          .max(12),
        insightsHeading: title,
        projectHeading: title,
        consultHeading: title,
        surveyLabel: title,
        quoteLabel: title,
        corporateLabel: title,
        projectPaths: z
          .array(z.string().regex(/^\/projects\/[a-z0-9-]+$/))
          .max(12),
        articlePaths: z
          .array(z.string().regex(/^\/insights\/[a-z0-9-]+$/))
          .max(12),
      })
      .optional(),
    blocks: blocks.optional(),
    canonicalPath: z.string().max(150).optional(),
    title,
    summary: copy,
    seoTitle: title,
    description: copy,
    scope: z.array(copy).max(20),
    deliverables: z.array(copy).max(20),
    exclusions: z.array(copy).max(20),
    faq: z.array(z.strictObject({ question: title, answer: copy })).max(16),
    readiness: z.enum(readiness),
    evidence: z.string().max(1200),
    owner: z.string().max(120),
    coverage: z.string().max(240),
    listed: z.boolean(),
    image: z
      .string()
      .regex(/^(?:|\/images\/network-hero.webp|\/media\/[a-f0-9-]{36})$/),
    alt: z.string().max(180),
    cta: z.enum(["network-site-survey", "network-rfq", "technical-support"]),
    sections: z
      .array(
        z.enum([
          "services",
          "industries",
          "process",
          "explorer",
          "portfolio",
          "projects",
          "insights",
        ]),
      )
      .max(7),
    featured: z
      .array(z.string().regex(/^\/it-solutions\/[a-z0-9]+(?:-[a-z0-9]+)*$/))
      .max(8),
  })
  .superRefine((v, ctx) => {
    if (v.image && !v.alt.trim())
      ctx.addIssue({
        code: "custom",
        message: "Describe the image for readers.",
      });
    if (
      v.readiness === "AVAILABLE" &&
      (!v.evidence.trim() || !v.owner.trim() || !v.coverage.trim())
    )
      ctx.addIssue({
        code: "custom",
        message: "Available services require evidence, owner and coverage.",
      });
    if (
      new Set(v.sections).size !== v.sections.length ||
      new Set(v.featured).size !== v.featured.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Each section and service may appear once.",
      });
  });
export type Content = z.infer<typeof contentSchema>;
export type Entry = {
  path: string;
  kind: (typeof categories)[number];
  content: Content;
};
export function validateEntry(entry: Entry) {
  contentSchema.parse(entry.content);
  const paths = {
    homepage: /^\/$/,
    division: /^\/it-solutions(?:\/network-services)?$/,
    service: /^\/it-solutions\/(?!network-services$)[a-z0-9]+(?:-[a-z0-9]+)*$/,
    industry: /^\/industries\/[a-z0-9]+(?:-[a-z0-9]+)*$/,
    project: /^\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*$/,
    landing: /^\/(industries|projects|privacy|terms)$/,
  };
  if (
    entry.kind === "homepage" &&
    entry.content.home &&
    (!/enterprise networking/i.test(
      entry.content.title + " " + entry.content.home.intro,
    ) ||
      !/it infrastructure/i.test(
        entry.content.title + " " + entry.content.home.intro,
      ))
  )
    throw Error(
      "Networking services need Enterprise Networking and IT Infrastructure in the opening copy.",
    );
  const canonical = entry.content.canonicalPath;
  if (
    canonical &&
    canonical !== entry.path &&
    (!["service", "industry", "project"].includes(entry.kind) ||
      !paths[entry.kind].test(canonical))
  )
    throw Error("Choose a canonical path in this collection.");
  if (!paths[entry.kind]?.test(entry.path) || entry.path.length > 150)
    throw Error("Invalid canonical path.");
  if (entry.kind === "homepage" && entry.content.sections[0] !== "services")
    throw Error("Networking services must follow the hero.");
  if (entry.kind === "homepage" && entry.content.cta !== "network-site-survey")
    throw Error("The homepage needs the site survey conversion.");
  if (
    entry.kind === "service" &&
    [
      entry.content.scope,
      entry.content.deliverables,
      entry.content.exclusions,
    ].some((items) => !items.length)
  )
    throw Error("Specify scope, deliverables and exclusions.");
  return entry;
}
