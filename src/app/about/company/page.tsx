import { AboutScrollFlow } from "@/components/about/about-scroll-flow";
import { DomainJsonLd } from "@/components/domain/domain-json-ld";
import { aboutPageList, aboutPages } from "@/content/about";
import { resolveAboutPage } from "@/content/resolve";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const page = await resolveAboutPage(aboutPages.company);
  const metadata = pageMetadata({
    title: "About VSGH",
    description: page.description,
    path: page.path,
  });
  return metadata;
}

export default async function CompanyPage() {
  const pages = await Promise.all(
    aboutPageList.map((page) => resolveAboutPage(page)),
  );

  return (
    <>
      <DomainJsonLd
        title="About VSGH"
        description={pages[0]?.description ?? aboutPages.company.description}
        path="/about/company"
        navLabel="About"
        parentName="About"
        parentPath="/about/company"
      />
      <AboutScrollFlow pages={pages} />
    </>
  );
}
