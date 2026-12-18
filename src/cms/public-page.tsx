import { NetworkPage } from "@/components/networking/network-page";
import { publishedEntries, routeEntry } from "./reader";
import { pageMetadata } from "@/lib/seo";
export async function renderPath(path: string) {
  return (
    <NetworkPage
      entry={await routeEntry(path)}
      entries={await publishedEntries()}
    />
  );
}
export async function metadataFor(path: string) {
  const { content } = await routeEntry(path);
  const meta = pageMetadata({
    title: content.seoTitle,
    description: content.description,
    path,
  });
  if (content.image)
    meta.openGraph = {
      ...meta.openGraph,
      images: [{ url: content.image, alt: content.alt }],
    };
  return meta;
}
