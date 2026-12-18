import { AboutPageView } from "@/components/about/about-page-view";
import { CapabilityPageView } from "@/components/domain/capability-page-view";
import type { AboutPageContent } from "@/content/about";
import {
  resolveAboutPage,
  resolveCapabilityPage,
  resolveInsightArticles,
} from "@/content/resolve";
import { insightsPage } from "@/content/insights";
import type { CapabilityPageContent } from "@/content/types";
import { pageMetadata } from "@/lib/seo";

export function capabilityRoute(
  fallback: CapabilityPageContent,
  nav: readonly { label: string; href: string }[] = [],
) {
  return {
    generateMetadata: async () => {
      const page = await resolveCapabilityPage(fallback);
      const metadata = pageMetadata({
        title: page.seoTitle,
        description: page.description,
        path: page.path,
      });
      return metadata;
    },
    Page: async () => {
      const page = await resolveCapabilityPage(fallback);

      return (
        <>
          <CapabilityPageView page={page} nav={nav} />
        </>
      );
    },
  };
}

export function insightsRoute() {
  return {
    generateMetadata: async () => {
      const page = await resolveCapabilityPage(insightsPage);
      const metadata = pageMetadata({
        title: page.seoTitle,
        description: page.description,
        path: page.path,
      });
      return metadata;
    },
    Page: async () => {
      const page = await resolveCapabilityPage(insightsPage);
      const articles = await resolveInsightArticles();

      return (
        <>
          <CapabilityPageView page={page} articles={articles} />
        </>
      );
    },
  };
}

export function aboutRoute(fallback: AboutPageContent) {
  return {
    generateMetadata: async () => {
      const page = await resolveAboutPage(fallback);
      const metadata = pageMetadata({
        title: page.seoTitle,
        description: page.description,
        path: page.path,
      });
      return metadata;
    },
    Page: async () => {
      const page = await resolveAboutPage(fallback);

      return (
        <>
          <AboutPageView page={page} />
        </>
      );
    },
  };
}
