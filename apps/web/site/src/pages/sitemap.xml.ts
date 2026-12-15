import type { APIRoute } from 'astro';

import { publishedBlogPaths } from '../blog/blog-posts';
import { readBlog } from '../blog/blog-database';
import { blogPostPath } from '../blog/blog-paths';
import { buildSitemap } from '../blog/xml';
import { getPagePath, locales, pageIds } from '../i18n/translations';

export const prerender = false;

export const GET: APIRoute = async ({ locals, site, url }) => {
  const posts = await readBlog(locals, publishedBlogPaths);
  const absolute = (path: string) => new URL(path, site ?? url).href;
  const pages = locales.flatMap((locale) => pageIds.map((page) => ({ url: absolute(getPagePath(locale, page)) })));
  const articles = posts.available
    ? posts.value.map((post) => ({ url: absolute(blogPostPath(post.locale, post.slug)), lastmod: post.modifiedAt }))
    : [];
  const xml = buildSitemap([...pages, ...articles]);

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
