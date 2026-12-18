import { BusinessPageView } from "@/components/domain/business-page-view";
import { resolveBusinessPage } from "@/content/resolve";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const page = await resolveBusinessPage();
  const metadata = pageMetadata({
    title: page.seoTitle,
    description: page.description,
    path: page.path,
  });
  return metadata;
}

export default async function BusinessPage() {
  const page = await resolveBusinessPage();

  return (
    <>
      <BusinessPageView page={page} />
    </>
  );
}
