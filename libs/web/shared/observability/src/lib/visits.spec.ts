import { expect, it } from 'vitest';

import { siteVisitPage, siteVisitPages } from './visits';

it('reports a single localized blog page category without exposing article slugs', () => {
  expect(siteVisitPages).toContain('blog');
  expect(siteVisitPage('/blog/')).toEqual({ locale: 'en', page: 'blog' });
  expect(siteVisitPage('/es/blog/page/12/')).toEqual({ locale: 'es', page: 'blog' });
  expect(siteVisitPage('/es/blog/synthetic-article/')).toEqual({ locale: 'es', page: 'blog' });
  expect(siteVisitPage('/blog/page/1/')).toBeUndefined();
  expect(siteVisitPage('/blog/rss.xml')).toBeUndefined();
  expect(siteVisitPage('/sitemap.xml')).toBeUndefined();
  expect(siteVisitPage('/es/projects/')).toEqual({ locale: 'es', page: 'projects' });
  expect(siteVisitPage('/')).toEqual({ locale: 'en', page: 'home' });
});

it('includes the Stack page in both visit locales', () => {
  expect(siteVisitPages).toContain('stack');
  expect(siteVisitPage('/stack/')).toEqual({ locale: 'en', page: 'stack' });
  expect(siteVisitPage('/es/stack/')).toEqual({ locale: 'es', page: 'stack' });
});
