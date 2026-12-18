import { ContactPageView } from "@/components/domain/contact-page-view";
import { contactPage } from "@/content/contact";
import { resolveContactPage } from "@/content/resolve";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const page = await resolveContactPage(contactPage);
  const metadata = pageMetadata({
    title: page.seoTitle,
    description: page.description,
    path: page.path,
  });
  return metadata;
}

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ enquiry?: string | string[] }>;
}) {
  const page = await resolveContactPage(contactPage);

  const { enquiry } = await searchParams;
  return (
    <ContactPageView
      page={page}
      enquiry={typeof enquiry === "string" ? enquiry : null}
    />
  );
}
