import { publicRelease } from "@/lib/public-release";
import { launchPartner } from "@/cms/launch-partner";
import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { database } from "@/db/connect";
import { businessPage } from "./business";
import { businessLineForSlug } from "./business-lines";
import { siteSettings } from "./site-settings";
import { normalizeGlobalProgrammePartners } from "./global-programme-partners";
import { normalizeInsightArticles } from "./insight-articles";
import type { CareerVacancy } from "./careers";
import { overlayPublishedContent } from "./sanitize-cms";
const page = cache(
  async <T extends object>(path: string, fallback: T): Promise<T> => {
    if (publicRelease()) return fallback;
    if (!process.env.DATABASE_URL) {
      if (process.env.NODE_ENV === "production")
        throw Error("Authoritative storage unavailable");
      return fallback;
    }
    const { rows } = await database().query(
      "SELECT r.payload FROM documents d LEFT JOIN revisions r ON r.document_id=d.id AND r.version=d.published WHERE d.path=$1",
      [path],
    );
    if (!rows.length || !rows[0].payload) notFound();
    return overlayPublishedContent(fallback, rows[0].payload);
  },
);
export function resolveCapabilityPage<T extends { path: string }>(fallback: T) {
  return page(fallback.path, fallback);
}
export const resolveAboutPage = resolveCapabilityPage,
  resolveContactPage = resolveCapabilityPage;
export const resolveBusinessPage = () => page(businessPage.path, businessPage);
export async function resolveBusinessLine(slug: string) {
  const data = businessLineForSlug(slug);
  return data ? page(data.path, data) : null;
}
export const resolveSiteSettings = () => page("settings/site", siteSettings);
async function collection(kind: string) {
  if (publicRelease())
    return kind === "partner" ? [launchPartner().partner] : [];
  if (!process.env.DATABASE_URL) return [];
  const { rows } = await database().query(
    "SELECT r.payload FROM documents d JOIN revisions r ON r.document_id=d.id AND r.version=d.published WHERE d.kind=$1 ORDER BY d.path",
    [kind],
  );
  return rows.map((r) => r.payload);
}
export async function resolveGlobalProgrammePartners() {
  return normalizeGlobalProgrammePartners(await collection("partner"));
}
export async function resolveInsightArticles() {
  return normalizeInsightArticles(await collection("article"), "published");
}
export async function resolveInsightArticle(slug: string) {
  return (await resolveInsightArticles()).find((a) => a.slug === slug) ?? null;
}
export async function resolveCareerVacancies(): Promise<CareerVacancy[]> {
  return collection("vacancy");
}
