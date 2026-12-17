import { metadataFor, renderPath } from "@/cms/public-page";
export const dynamic = "force-dynamic";
export async function generateMetadata(p: {
  params: Promise<{ slug: string }>;
}) {
  return metadataFor("/it-solutions/" + (await p.params).slug);
}
export default async function Page(p: { params: Promise<{ slug: string }> }) {
  return renderPath("/it-solutions/" + (await p.params).slug);
}
