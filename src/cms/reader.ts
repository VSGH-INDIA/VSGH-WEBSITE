import { publicRelease } from "@/lib/public-release";
import { launchEntries } from "@/content/launch";
import "server-only";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { database } from "@/db/connect";
import { contentSchema, type Entry } from "./model";
export const publishedEntries = cache(async (): Promise<Entry[]> => {
  if (publicRelease()) return launchEntries;
  if (!process.env.DATABASE_URL) return [];
  const { rows } = await database().query(
    "SELECT d.path,d.kind,r.payload FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version=d.published WHERE d.kind IN ('homepage','division','service','industry','project','landing') ORDER BY d.path",
  );
  const alias = new Map<string, string>(
    (
      await database().query(
        "SELECT path,canonical FROM published_paths WHERE path<>canonical",
      )
    ).rows.map((r) => [r.path, r.canonical]),
  );
  return rows
    .map((row) => ({
      path: row.path,
      kind: row.kind,
      content: contentSchema.parse(row.payload),
    }))
    .map((e) => ({
      ...e,
      content: {
        ...e.content,
        ...(e.content.home
          ? {
              home: {
                ...e.content.home,
                secondaryPath:
                  alias.get(e.content.home.secondaryPath) ??
                  e.content.home.secondaryPath,
                divisions: e.content.home.divisions.map((d) => ({
                  ...d,
                  href: alias.get(d.href) ?? d.href,
                })),
                connections: e.content.home.connections.map((d) => ({
                  ...d,
                  servicePath: alias.get(d.servicePath) ?? d.servicePath,
                })),
                projectPaths: e.content.home.projectPaths.map(
                  (p) => alias.get(p) ?? p,
                ),
              },
            }
          : {}),
        industryPaths: e.content.industryPaths?.map((p) => alias.get(p) ?? p),
        featured: e.content.featured.map((p) => alias.get(p) ?? p),
      },
    }))
    .filter(
      (e) =>
        e.content.listed &&
        (!e.content.expiresOn ||
          e.content.expiresOn >= new Date().toISOString().slice(0, 10)) &&
        !["PLANNED", "UNAVAILABLE"].includes(e.content.readiness),
    );
});
export async function routeEntry(path: string) {
  const entries = await publishedEntries();
  const entry = entries.find((e) => e.path === path);
  if (entry) return entry;
  if (publicRelease()) notFound();
  if (process.env.DATABASE_URL) {
    const {
      rows: [r],
    } = await database().query(
      "SELECT destination FROM redirects JOIN documents ON documents.path=redirects.destination AND documents.published IS NOT NULL WHERE source=$1 UNION ALL SELECT canonical FROM published_paths WHERE path=$1 AND canonical<>path",
      [path],
    );
    if (r) permanentRedirect(r.destination);
  }
  if (!process.env.DATABASE_URL)
    throw Error("Authoritative storage unavailable");
  notFound();
}
