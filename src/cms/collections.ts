import { z } from "zod";
const title = z.string().trim().min(2).max(150),
  text = z.string().trim().min(2).max(4000);
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
const route = z
  .string()
  .regex(/^\/(it-solutions|industries|projects)\/[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const collectionSchemas = {
  article: z.strictObject({
    slug,
    title,
    summary: text,
    category: title,
    author: z.string().max(150),
    publicationDate: z.iso.date(),
    body: z
      .array(z.strictObject({ title: z.string().max(150), body: text }))
      .min(1)
      .max(40),
    seoTitle: title,
    description: text,
    lifecycle: z.literal("published"),
    mediaLabel: z.string().max(150),
  }),
  vacancy: z.strictObject({
    slug,
    title,
    discipline: title,
    location: title,
    posted: z.iso.date(),
    status: z.enum(["open", "closed"]),
    summary: text,
  }),
  redirect: z
    .strictObject({ source: route, destination: route, reason: text })
    .refine(
      (r) => r.source !== r.destination,
      "Choose a different destination",
    ),
};
export type CollectionKind = keyof typeof collectionSchemas;
export function collectionDraft(
  kind: CollectionKind,
  path: string,
  title: string,
  summary: string,
) {
  const slug = path.split("/").at(-1)!;
  const today = new Date().toISOString().slice(0, 10);
  if (kind === "article" && path === "/insights/" + slug)
    return collectionSchemas.article.parse({
      slug,
      title,
      summary,
      category: "Engineering",
      author: "",
      publicationDate: today,
      body: [{ title: "", body: summary }],
      seoTitle: title,
      description: summary,
      lifecycle: "published",
      mediaLabel: "",
    });
  if (kind === "vacancy" && path === "vacancy/" + slug)
    return collectionSchemas.vacancy.parse({
      slug,
      title,
      discipline: title,
      location: "Scope under review",
      posted: today,
      status: "closed",
      summary,
    });
  if (kind === "redirect" && path.startsWith("redirect/"))
    return collectionSchemas.redirect.parse({
      source: path.slice(8),
      destination: title,
      reason: summary,
    });
  throw Error("Invalid record path");
}
