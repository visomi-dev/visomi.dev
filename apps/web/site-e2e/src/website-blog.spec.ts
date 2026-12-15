import { createHash } from 'node:crypto';

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('shows the newest articles first and paginates both languages', async ({ page }) => {
  for (const { prefix, newest, oldest } of [
    { prefix: '', newest: 'Synthetic post 11 & examples', oldest: 'Synthetic post 1 & examples' },
    { prefix: '/es', newest: 'Artículo sintético 11', oldest: 'Artículo sintético 1' },
  ]) {
    const index = `${prefix}/blog/`;
    const second = `${index}page/2/`;

    await page.goto(index);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blog');

    await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText(newest);

    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(10);

    await page.locator(`main a[href="${second}"]`).first().click();

    await expect(page).toHaveURL(second);

    await expect(page.getByRole('link', { name: oldest, exact: true })).toBeVisible();

    await expect(page.locator('main nav [aria-current="page"]')).toBeVisible();

    await page.locator(`main a[href="${index}"]`).first().click();

    await expect(page).toHaveURL(index);
  }
});

test('renders articles, dates, RSS discovery and published translations', async ({ page }) => {
  const cspErrors: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error' && /content security policy/i.test(message.text())) {
      cspErrors.push(message.text());
    }
  });

  const response = await page.goto('/blog/synthetic-post-11/');
  const published = '2024-01-11T00:00:00.000Z';
  const modified = '2024-02-11T00:00:00.000Z';
  const canonical = 'https://visomi.dev/blog/synthetic-post-11/';
  const structuredData = page.locator('head script[type="application/ld+json"]');
  const image = page.locator('meta[property="og:image"]');

  expect(response?.headers()['content-security-policy']).toContain("script-src 'self' 'sha256-");

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Synthetic post 11 & examples');

  await expect(page.locator('article strong')).toHaveText('article body');

  await expect(page.locator('article time')).toHaveAttribute('datetime', /^2024-01-11T/);

  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');

  await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute('content', published);

  await expect(page.locator('meta[property="article:modified_time"]')).toHaveAttribute('content', modified);

  await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute('content', 'es_ES');

  await expect(image).toHaveAttribute('content', /\/images\/seo\/en\/blog\.png/);

  await expect(structuredData).toHaveCount(1);

  const englishData = await structuredData.textContent();
  const englishImage = await image.getAttribute('content');
  const digest = createHash('sha256').update(englishData!).digest('base64');

  expect(response?.headers()['content-security-policy']).toContain(`'sha256-${digest}'`);
  expect(JSON.parse(englishData!)).toEqual({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: 'Synthetic post 11 & examples',
        description:
          'A synthetic article used to verify how the portfolio displays published posts, article summaries, translated content, and feed metadata.',
        datePublished: published,
        dateModified: modified,
        author: expect.objectContaining({ '@type': 'Person', name: 'Michael Villalba' }),
        inLanguage: 'en',
        mainEntityOfPage: canonical,
        image: englishImage,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://visomi.dev/' },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://visomi.dev/blog/' },
          { '@type': 'ListItem', position: 3, name: 'Synthetic post 11 & examples', item: canonical },
        ],
      },
    ],
  });

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/blog\/synthetic-post-11\/$/);

  await expect(page.locator('link[type="application/rss+xml"]')).toHaveAttribute('href', /\/blog\/rss\.xml$/);

  await expect(page.locator('head link[hreflang="es"]')).toHaveAttribute(
    'href',
    /\/es\/blog\/articulo-sintetico-11\/$/,
  );

  await page.getByRole('main').getByRole('link', { name: 'Read in Spanish' }).click();

  await expect(page).toHaveURL('/es/blog/articulo-sintetico-11/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'es');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Artículo sintético 11');

  await expect(page.locator('article time')).toHaveText('11 de enero de 2024');

  await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute('content', 'en_US');

  await expect(image).toHaveAttribute('content', /\/images\/seo\/es\/blog\.png/);

  await expect(structuredData).toHaveCount(1);

  const spanishData = await structuredData.textContent();
  const spanishImage = await image.getAttribute('content');
  const [spanishArticle, spanishBreadcrumbs] = JSON.parse(spanishData!)['@graph'];

  expect(spanishArticle).toMatchObject({
    '@type': 'BlogPosting',
    headline: 'Artículo sintético 11',
    inLanguage: 'es',
    mainEntityOfPage: 'https://visomi.dev/es/blog/articulo-sintetico-11/',
    image: spanishImage,
  });
  expect(spanishBreadcrumbs).toMatchObject({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { position: 1, name: 'Inicio', item: 'https://visomi.dev/es/' },
      { position: 2, name: 'Blog', item: 'https://visomi.dev/es/blog/' },
      { position: 3, name: 'Artículo sintético 11', item: 'https://visomi.dev/es/blog/articulo-sintetico-11/' },
    ],
  });

  await page.goto('/blog/synthetic-english-only/');

  await expect(page.locator('head link[hreflang="es"]')).toHaveCount(0);

  await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveCount(0);

  expect(cspErrors).toEqual([]);
});

test('returns 404 for unpublished articles and invalid or out-of-range pages', async ({ request }) => {
  for (const locale of ['', '/es']) {
    for (const path of ['synthetic-draft/', 'synthetic-future/', 'page/1/', 'page/03/', 'page/3/']) {
      const response = await request.get(`${locale}/blog/${path}`);

      expect(response.status()).toBe(404);
    }
  }
});

test('serves valid localized RSS and a sitemap containing only public URLs', async ({ request, page }) => {
  for (const { url, selector, expected } of [
    { url: '/blog/rss.xml', selector: 'channel > title', expected: ['visomi.dev | Blog'] },
    { url: '/blog/rss.xml', selector: 'item > title', expected: ['Synthetic post 11 & examples'] },
    { url: '/es/blog/rss.xml', selector: 'channel > title', expected: ['visomi.dev | Blog de ingeniería'] },
    { url: '/es/blog/rss.xml', selector: 'item > title', expected: ['Artículo sintético 11'] },
    {
      url: '/sitemap.xml',
      selector: 'url > lastmod',
      expected: ['2024-02-11T00:00:00.000Z'],
    },
    {
      url: '/sitemap.xml',
      selector: 'url > loc',
      expected: [
        '/privacy/',
        '/es/journey/',
        '/blog/',
        '/es/blog/',
        '/blog/synthetic-post-11/',
        '/es/blog/articulo-sintetico-11/',
      ],
    },
  ]) {
    const response = await request.get(url);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('xml');

    const xml = await response.text();
    const values = await page.evaluate(
      ({ xml, selector }) => {
        const parsed = new DOMParser().parseFromString(xml, 'application/xml');

        return {
          errors: parsed.querySelectorAll('parsererror').length,
          values: [...parsed.querySelectorAll(selector)].map((item) => item.textContent),
        };
      },
      { xml, selector },
    );

    expect(values.errors).toBe(0);
    for (const value of expected) {
      expect(values.values.some((item) => item?.endsWith(value))).toBe(true);
    }
    expect(xml).not.toMatch(/synthetic-(draft|future)|\/blog\/page\/|security\.txt/);
  }

  const robots = await request.get('/robots.txt');
  const robotsText = await robots.text();

  expect(robots.status()).toBe(200);
  expect(robotsText).toMatch(/^Sitemap: https?:\/\/.+\/sitemap\.xml$/m);
});

test('gives every sitemap URL a unique branded title and a 120–160 character description', async ({
  request,
  page,
}) => {
  const sitemap = await request.get('/sitemap.xml');

  expect(sitemap.ok()).toBe(true);

  const xml = await sitemap.text();
  const paths = await page.evaluate((xml) => {
    const document = new DOMParser().parseFromString(xml, 'application/xml');

    return [...document.querySelectorAll('url > loc')].map((loc) => new URL(loc.textContent!).pathname);
  }, xml);

  expect(paths).toEqual(expect.arrayContaining(['/', '/es/', '/resume/', '/es/resume/']));

  const titles = new Set<string>();

  for (const path of paths) {
    await test.step(path, async () => {
      const response = await request.get(path, { maxRedirects: 0 });

      expect(response.status()).toBe(200);

      const html = await response.text();
      const metadata = await page.evaluate((html) => {
        const document = new DOMParser().parseFromString(html, 'text/html');

        return {
          title: document.title,
          description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
          ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
        };
      }, html);
      const descriptionLength = [...metadata.description.trim()].length;

      expect(metadata.title).toMatch(/^visomi\.dev \| \S/);
      expect(metadata.ogTitle).toBe(metadata.title);
      expect(titles.has(metadata.title), `Duplicate title: ${metadata.title}`).toBe(false);
      expect(descriptionLength).toBeGreaterThanOrEqual(120);
      expect(descriptionLength).toBeLessThanOrEqual(160);
      titles.add(metadata.title);
    });
  }
});

for (const path of ['/blog/', '/blog/synthetic-post-11/']) {
  test(`passes axe on ${path}`, async ({ page }) => {
    await page.goto(path);

    await page.evaluate(() => document.fonts.ready);

    const audit = await new AxeBuilder({ page }).analyze();

    expect(audit.violations).toEqual([]);
  });
}
