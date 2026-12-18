import { publicRelease } from "@/lib/public-release";
import type { MetadataRoute } from "next";
import { publishedEntries } from "@/cms/reader";
import { resolveInsightArticles } from "@/content/resolve";
import { IMPLEMENTED_ROUTES } from "@/lib/navigation";
import { absoluteUrl } from "@/lib/seo";
import { database } from "@/db/connect";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const network = await publishedEntries(),
    articles = await resolveInsightArticles();
  const legacy =
    !publicRelease() && process.env.DATABASE_URL
      ? (
          await database().query(
            "SELECT path FROM documents WHERE kind='corporate' AND published IS NOT NULL",
          )
        ).rows.map((r) => r.path as string)
      : IMPLEMENTED_ROUTES;
  return [
    ...new Set([
      ...legacy,
      ...network.map((e) => e.path),
      ...articles.map((a) => "/insights/" + a.slug),
    ]),
  ]
    .filter((p) => p.startsWith("/"))
    .map((path) => ({
      url: absoluteUrl(path),
      priority: path === "/" ? 1 : 0.7,
    }));
}
