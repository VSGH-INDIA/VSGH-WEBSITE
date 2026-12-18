import { CapabilityPageView } from "@/components/domain/capability-page-view";
import { careersPage } from "@/content/careers";
import {
  resolveCapabilityPage,
  resolveCareerVacancies,
} from "@/content/resolve";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const page = await resolveCapabilityPage(careersPage);
  const metadata = pageMetadata({
    title: page.seoTitle,
    description: page.description,
    path: page.path,
  });
  return metadata;
}

export default async function CareersPage() {
  const [page, vacancies] = await Promise.all([
    resolveCapabilityPage(careersPage),
    resolveCareerVacancies(),
  ]);

  return (
    <>
      <CapabilityPageView page={page} vacancies={vacancies} />
    </>
  );
}
