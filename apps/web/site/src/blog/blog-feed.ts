import type { APIContext } from 'astro';

import { createTranslator, getPagePath, type Locale } from '../i18n/translations';

import { listPublishedBlogPosts } from './blog-posts';
import { readBlog } from './blog-database';
import { blogFeedPath, blogPostPath } from './blog-paths';
import { buildRss } from './xml';

const RSS_POST_LIMIT = 50;

export async function blogFeed(context: APIContext, locale: Locale): Promise<Response> {
  const result = await readBlog(context.locals, (database) =>
    listPublishedBlogPosts(database, locale, { limit: RSS_POST_LIMIT, offset: 0 }),
  );

  if (!result.available) {
    return new Response('Service unavailable', { status: 503 });
  }

  const t = createTranslator(locale);
  const absolute = (path: string) => new URL(path, context.site ?? context.url).href;
  const xml = buildRss({
    title: `visomi.dev | ${t('blogPageTitle')}`,
    description: t('blogMetaDescription'),
    url: absolute(getPagePath(locale, 'blog')),
    self: absolute(blogFeedPath(locale)),
    language: locale,
    posts: result.value.map((post) => ({ ...post, url: absolute(blogPostPath(locale, post.slug)) })),
  });

  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
