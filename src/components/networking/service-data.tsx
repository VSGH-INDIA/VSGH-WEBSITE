import type { Entry } from "@/cms/model";
import { SITE_ORIGIN } from "@/lib/site";
export function ServiceData({ entry }: { entry: Entry }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: entry.content.title,
    description: entry.content.summary,
    url: new URL(entry.path, SITE_ORIGIN).href,
    provider: {
      "@type": "Organization",
      name: "VSGH India Pvt Ltd",
      url: SITE_ORIGIN,
    },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
