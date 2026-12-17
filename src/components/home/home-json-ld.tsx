import { SITE_DESCRIPTION, SITE_NAME, SITE_ORIGIN } from "@/lib/site";

export function HomeJsonLd({
  description = SITE_DESCRIPTION,
  title = SITE_NAME,
  path = "/",
}: {
  description?: string;
  title?: string;
  path?: string;
}) {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: SITE_NAME,
        url: SITE_ORIGIN,
        description,
      },
      {
        "@type": "WebPage",
        name: title,
        description,
        url: new URL(path, SITE_ORIGIN).href,
        isPartOf: {
          "@type": "WebSite",
          name: SITE_NAME,
          url: SITE_ORIGIN,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_ORIGIN,
          },
          ...(path !== "/"
            ? [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: title,
                  item: new URL(path, SITE_ORIGIN).href,
                },
              ]
            : []),
        ],
      },
    ],
  };

  const json = JSON.stringify(data).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
