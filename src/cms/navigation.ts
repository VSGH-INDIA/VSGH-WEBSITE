import { publicRelease } from "@/lib/public-release";
import { launchEntries } from "@/content/launch";
import { cache } from "react";
import { database } from "@/db/connect";
import {
  PRIMARY_NAV,
  CORPORATE_NAV,
  IMPLEMENTED_ROUTES,
} from "@/lib/navigation";
import { z } from "zod";
import { isSafeInternalPath } from "@/lib/safe-url";
export const footerCopy = {
  footerHeading: "Engineering, technology & infrastructure.",
  footerSummary:
    "VSGH India Pvt Ltd brings together networking, aerospace, materials research and international trade.",
};
export const menuSchema = z.strictObject({
  footerHeading: z.string().trim().min(2).max(150).optional(),
  footerSummary: z.string().trim().min(2).max(500).optional(),
  primary: z
    .array(
      z.strictObject({
        label: z.string().min(1).max(70),
        href: z
          .string()
          .regex(/^\/[a-z0-9/-]*$/)
          .refine(isSafeInternalPath),
      }),
    )
    .min(1)
    .max(10),
  footer: z
    .array(
      z.strictObject({
        label: z.string().min(1).max(70),
        href: z
          .string()
          .regex(/^\/[a-z0-9/-]*$/)
          .refine(isSafeInternalPath),
      }),
    )
    .max(25),
});
export const menuDefaults = {
  primary: [...PRIMARY_NAV],
  footer: [
    ...PRIMARY_NAV,
    ...CORPORATE_NAV.filter((a) => !PRIMARY_NAV.some((b) => b.href === a.href)),
  ],
};
export const publicMenu = cache(async () => {
  if (publicRelease())
    return {
      ...menuDefaults,
      ...footerCopy,
      paths: [
        ...new Set([
          ...IMPLEMENTED_ROUTES,
          ...launchEntries.map((e) => e.path),
        ]),
      ],
    };
  if (!process.env.DATABASE_URL)
    return {
      ...footerCopy,
      primary: PRIMARY_NAV.filter((n) => n.href !== "/it-solutions"),
      footer: menuDefaults.footer.filter((n) => n.href !== "/it-solutions"),
      paths: Array.from<string>(IMPLEMENTED_ROUTES),
    };
  const db = database(),
    routes = await db.query("SELECT path,canonical FROM published_paths"),
    paths: string[] = routes.rows.map((r) => r.path);
  const canonical = new Map<string, string>(
    routes.rows.map((r) => [r.path, r.canonical]),
  );
  const current = (n: { href: string; label: string }) => ({
    ...n,
    href: canonical.get(n.href) ?? n.href,
  });
  const doc = await db.query(
    "SELECT r.payload FROM documents d LEFT JOIN revisions r ON r.document_id=d.id AND r.version=d.published WHERE d.path='settings/navigation'",
  );
  const menu = doc.rowCount
    ? doc.rows[0].payload
      ? menuSchema.parse(doc.rows[0].payload)
      : { primary: [], footer: [] }
    : menuDefaults;
  return {
    footerHeading:
      ("footerHeading" in menu && menu.footerHeading) ||
      footerCopy.footerHeading,
    footerSummary:
      ("footerSummary" in menu && menu.footerSummary) ||
      footerCopy.footerSummary,
    primary: menu.primary.map(current).filter((n) => paths.includes(n.href)),
    footer: [
      ...menu.footer,
      ...["/privacy", "/terms"]
        .filter((p) => !menu.footer.some((n) => n.href === p))
        .map((href) => ({
          href,
          label: href === "/privacy" ? "Privacy notice" : "Terms",
        })),
    ]
      .map(current)
      .filter((n) => paths.includes(n.href)),
    paths,
  };
});
