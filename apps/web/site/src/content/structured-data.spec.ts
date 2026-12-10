import { describe, expect, it } from 'vitest';

import { getSiteContent } from './site-content';
import {
  buildArticleStructuredData,
  buildHomeStructuredData,
  buildResumeStructuredData,
  serializeStructuredData,
} from './structured-data';

describe('structured data', () => {
  const origin = 'https://example.test';

  it.each(['en', 'es'] as const)('uses the public profile on home and resume in %s', (locale) => {
    const { resume } = getSiteContent(locale);
    const url = new URL(locale === 'en' ? '/' : '/es/', origin).href;
    const person = {
      '@type': 'Person',
      name: 'Michael Villalba',
      jobTitle: resume.headline,
      url: 'https://visomi.dev',
      sameAs: ['https://github.com/visomi-dev', 'https://linkedin.com/in/visomi'],
    };

    expect(buildHomeStructuredData(locale, 'visomi.dev', url)).toEqual([
      { '@type': 'WebSite', name: 'visomi.dev', url, inLanguage: locale },
      person,
    ]);
    expect(buildResumeStructuredData(locale)).toEqual([person]);
  });

  it.each([
    { locale: 'en', prefix: '', home: 'Home' },
    { locale: 'es', prefix: '/es', home: 'Inicio' },
  ] as const)('builds the article and breadcrumbs in $locale', ({ locale, prefix, home }) => {
    const article = {
      headline: 'Synthetic article',
      description: 'Synthetic description',
      publishedAt: new Date('2024-01-01T00:00:00Z'),
      modifiedAt: new Date('2024-01-02T00:00:00Z'),
      url: `${origin}${prefix}/blog/synthetic/`,
      image: `${origin}/images/seo/${locale}/blog.png`,
    };

    expect(buildArticleStructuredData(locale, article)).toEqual([
      {
        '@type': 'BlogPosting',
        headline: article.headline,
        description: article.description,
        datePublished: article.publishedAt.toISOString(),
        dateModified: article.modifiedAt.toISOString(),
        author: buildResumeStructuredData(locale)[0],
        inLanguage: locale,
        mainEntityOfPage: article.url,
        image: article.image,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: home, item: `${origin}${prefix}/` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}${prefix}/blog/` },
          { '@type': 'ListItem', position: 3, name: article.headline, item: article.url },
        ],
      },
    ]);
  });

  it('escapes HTML delimiters and preserves the original JSON data', () => {
    const graph = [{ headline: '</script><p> & " examples' }];
    const serialized = serializeStructuredData(graph);

    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual({ '@context': 'https://schema.org', '@graph': graph });
  });
});
