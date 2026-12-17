import { InsightArticleView } from "@/components/domain/insight-article-view";
import { resolveInsightArticle } from "@/content/resolve";
import { previewRobotsMetadata } from "@/lib/indexing";
import { pageMetadata } from "@/lib/seo";
import { resolveInsightArticles } from "@/content/resolve";
import { notFound } from "next/navigation";

export async function generateStaticParams() {
  const articles = await resolveInsightArticles();
  return articles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await resolveInsightArticle(slug);
  if (!article) {
    return { robots: previewRobotsMetadata() };
  }
  const metadata = pageMetadata({
    title: article.seoTitle,
    description: article.description,
    path: `/insights/${article.slug}`,
  });
  if (article.status !== "published") {
    return {
      ...metadata,
      robots: previewRobotsMetadata(),
    };
  }
  return metadata;
}

export default async function InsightArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await resolveInsightArticle(slug);
  if (!article) {
    notFound();
  }

  return <InsightArticleView article={article} preview={false} />;
}
