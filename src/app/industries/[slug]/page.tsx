import { metadataFor, renderPath } from "@/cms/public-page";
export const dynamic = "force-dynamic";
export async function generateMetadata(p: {
  params: Promise<{ slug: string }>;
}) {
  return metadataFor("/industries/" + (await p.params).slug);
}
export default async function Page(p: { params: Promise<{ slug: string }> }) {
  return renderPath("/industries/" + (await p.params).slug);
}
