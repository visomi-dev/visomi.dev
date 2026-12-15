import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const forbiddenWords = [
  /\b(?:audited|auditad[oa]s?|secure|segur[oa]s?|unbreakable|irrompible|inquebrantable)\b/iu,
  /\b(?:production[-\s]ready|military[-\s]grade|list[oa]s? para producción|grado militar)\b/iu,
];

for (const { locale, path, title, description, barrier } of [
  {
    locale: 'en',
    path: '/stack/',
    title: 'visomi.dev | Visomi Stack architecture',
    description:
      'Explore the Visomi Stack gateway, authentication, and persistence by domain, including how the Vault example handles encrypted data and its current limits.',
    barrier: /independent cryptographic review is pending.+release barrier/i,
  },
  {
    locale: 'es',
    path: '/es/stack/',
    title: 'visomi.dev | Arquitectura de Visomi Stack',
    description:
      'Explora la arquitectura de Visomi Stack, su gateway, la autenticación y la persistencia por dominio, con los límites actuales del ejemplo de Vault.',
    barrier: /revisión criptográfica independiente sigue pendiente.+requisito para publicar/i,
  },
]) {
  test(`presents the Stack architecture and release limits in ${locale}`, async ({ page, request }) => {
    const response = await page.goto(path);
    const main = page.getByRole('main');

    expect(response?.status()).toBe(200);

    await expect(page.locator('html')).toHaveAttribute('lang', locale);

    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Visomi Stack');

    await expect(page).toHaveTitle(title);

    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);

    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);

    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description);

    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');

    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://visomi.dev${path}`);

    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      new RegExp(`/images/seo/${locale}/stack\\.png`),
    );

    await expect(main.locator(`a[href="https://stack.visomi.dev/${locale}/"]`)).toBeVisible();

    await expect(main.locator('a[href="https://github.com/visomi-dev/visomi-stack"]')).toBeVisible();

    await expect(page.locator(`nav a[href="${path}"][aria-current="page"]:visible`)).toBeVisible();

    await expect(page.locator(`footer a[href="${path}"]`)).toBeVisible();

    await expect(main).toContainText(barrier);

    for (const forbidden of forbiddenWords) {
      await expect(page.locator('body')).not.toContainText(forbidden);
    }

    const sitemap = await request.get('/sitemap.xml');
    const xml = await sitemap.text();

    expect(sitemap.status()).toBe(200);
    expect(xml).toContain(`<loc>https://visomi.dev${path}</loc>`);

    await page.evaluate(() => document.fonts.ready);

    const audit = await new AxeBuilder({ page }).analyze();

    expect(audit.violations).toEqual([]);
  });
}
