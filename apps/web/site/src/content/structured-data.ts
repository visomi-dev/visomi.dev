import { createTranslator, getPagePath, type Locale } from '../i18n/translations';

import { getSiteContent } from './site-content';

export type ArticleMetadata = {
  publishedAt: Date;
  modifiedAt: Date;
};

function person(locale: Locale) {
  const { resume } = getSiteContent(locale);

  return {
    '@type': 'Person',
    name: createTranslator(locale)('resumeName'),
    jobTitle: resume.headline,
    url: `https://${resume.website}`,
    sameAs: [`https://${resume.github}`, `https://${resume.linkedin}`],
  };
}

export function buildHomeStructuredData(locale: Locale, name: string, url: string) {
  return [{ '@type': 'WebSite', name, url, inLanguage: locale }, person(locale)];
}

export function buildResumeStructuredData(locale: Locale) {
  return [person(locale)];
}

export function buildArticleStructuredData(
  locale: Locale,
  article: ArticleMetadata & { headline: string; description: string; url: string; image: string },
) {
  const t = createTranslator(locale);
  const breadcrumbs = [
    { name: t('breadcrumbHome'), item: new URL(getPagePath(locale, 'home'), article.url).href },
    { name: t('blogTitle'), item: new URL(getPagePath(locale, 'blog'), article.url).href },
    { name: article.headline, item: article.url },
  ];

  return [
    {
      '@type': 'BlogPosting',
      headline: article.headline,
      description: article.description,
      datePublished: article.publishedAt.toISOString(),
      dateModified: article.modifiedAt.toISOString(),
      author: person(locale),
      inLanguage: locale,
      mainEntityOfPage: article.url,
      image: article.image,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        ...crumb,
      })),
    },
  ];
}

export function serializeStructuredData(graph: object[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
}
