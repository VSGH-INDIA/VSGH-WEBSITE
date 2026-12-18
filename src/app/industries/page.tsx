import { metadataFor, renderPath } from "@/cms/public-page";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return metadataFor("/industries");
}
export default async function Page() {
  return renderPath("/industries");
}
