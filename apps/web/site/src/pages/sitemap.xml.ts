import type { APIRoute } from 'astro';

import { publishedBlogPaths } from '../blog/blog-posts';
import { readBlog } from '../blog/blog-database';
import { blogPostPath } from '../blog/blog-paths';
import { buildSitemap } from '../blog/xml';
import { getPagePath, locales, pageIds } from '../i18n/translations';

export const prerender = false;

export const GET: APIRoute = async ({ locals, site, url }) => {
  const posts = await readBlog(locals, publishedBlogPaths);
  const pagePaths = locales.flatMap((locale) => pageIds.map((page) => getPagePath(locale, page)));
  const postPaths = posts.available ? posts.value.map((post) => blogPostPath(post.locale, post.slug)) : [];
  const paths = [...pagePaths, ...postPaths];
  const xml = buildSitemap(paths.map((path) => new URL(path, site ?? url).href));

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
