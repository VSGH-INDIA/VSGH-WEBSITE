import { z } from "zod";
import { isSafeInternalPath } from "@/lib/safe-url";
const line = z.string().trim().min(1).max(1600),
  title = z.string().trim().min(1).max(150);
export const blockTypes = [
  "paragraph",
  "list",
  "table",
  "links",
  "statistic",
  "image",
  "process",
  "faq",
  "services",
  "industries",
  "projects",
] as const;
const link = z.strictObject({
  label: title,
  href: z.string().refine(isSafeInternalPath),
});
export const blocks = z
  .array(
    z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("paragraph"), title, body: line }),
      z.strictObject({
        type: z.literal("list"),
        title,
        items: z.array(line).min(1).max(20),
      }),
      z.strictObject({
        type: z.literal("process"),
        title,
        items: z.array(line).min(1).max(20),
      }),
      z.strictObject({
        type: z.literal("table"),
        title,
        columns: z.array(title).min(1).max(8),
        rows: z.array(z.array(line).min(1).max(8)).min(1).max(30),
      }),
      z.strictObject({
        type: z.literal("links"),
        title,
        links: z.array(link).min(1).max(12),
      }),
      z.strictObject({
        type: z.literal("statistic"),
        title,
        value: title,
        evidence: line,
      }),
      z.strictObject({
        type: z.literal("image"),
        title,
        image: z.string().regex(/^\/media\/[a-f0-9-]{36}$/),
        alt: title,
      }),
      z.strictObject({
        type: z.literal("faq"),
        title,
        questions: z
          .array(z.strictObject({ question: title, answer: line }))
          .min(1)
          .max(15),
      }),
      z.strictObject({
        type: z.enum(["services", "industries", "projects"]),
        title,
      }),
    ]),
  )
  .max(24)
  .superRefine((values, ctx) => {
    for (const b of values)
      if (
        b.type === "table" &&
        b.rows.some((r) => r.length !== b.columns.length)
      )
        ctx.addIssue({
          code: "custom",
          message: "Each table row needs a value for every column.",
        });
  });
export type Block = z.infer<typeof blocks>[number];
import type { Fields } from "./structured";
export function emptyBlock(type: (typeof blockTypes)[number]): Fields {
  switch (type) {
    case "paragraph":
      return { type, title: "", body: "" };
    case "list":
    case "process":
      return { type, title: "", items: [""] };
    case "table":
      return { type, title: "", columns: [""], rows: [[""]] };
    case "links":
      return { type, title: "", links: [{ label: "", href: "/" }] };
    case "statistic":
      return { type, title: "", value: "", evidence: "" };
    case "image":
      return { type, title: "", image: "", alt: "" };
    case "faq":
      return { type, title: "", questions: [{ question: "", answer: "" }] };
    default:
      return { type, title: "" };
  }
}
