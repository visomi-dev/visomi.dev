import type { APIContext } from 'astro';
import { expect, it, vi } from 'vitest';

import type { DatabaseResource } from '@visomi-stack/backend-shared/lib/database/database';

import { GET } from '../pages/sitemap.xml';

import { publishedBlogPaths } from './blog-posts';

vi.mock('./blog-posts', () => ({ publishedBlogPaths: vi.fn() }));

const site = new URL('https://example.test');
const pagePaths = ['/', '/journey/', '/projects/', '/resume/', '/contact/', '/privacy/', '/blog/', '/stack/'];
const staticUrls = [...pagePaths, ...pagePaths.map((path) => `/es${path}`)].map((path) => new URL(path, site).href);
const embeddedDatabase = { db: {} } as DatabaseResource;

it.each([
  { description: 'the gateway has no database', database: null, queries: 0 },
  { description: 'the database query fails', database: embeddedDatabase, queries: 1 },
])('serves the bilingual sitemap with HTTP 200 when $description', async ({ database, queries }) => {
  vi.mocked(publishedBlogPaths).mockReset().mockRejectedValue(new Error('synthetic query failure'));
  const response = await GET({ locals: { database }, site, url: new URL('/sitemap.xml', site) } as APIContext);
  const xml = await response.text();
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  const locations = [...document.querySelectorAll('url > loc')].map((item) => item.textContent);

  expect(publishedBlogPaths).toHaveBeenCalledTimes(queries);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
  expect(document.querySelector('parsererror')).toBeNull();
  expect(locations).toEqual(staticUrls);
});
