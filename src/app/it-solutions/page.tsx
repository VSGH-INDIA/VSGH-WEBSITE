import { metadataFor, renderPath } from "@/cms/public-page";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return metadataFor("/it-solutions");
}
export default async function Page() {
  return renderPath("/it-solutions");
}
