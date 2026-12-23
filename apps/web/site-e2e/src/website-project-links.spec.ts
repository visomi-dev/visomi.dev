import { expect, test } from '@playwright/test';

const liveProjects = [
  { title: 'Nive', origin: 'https://www.gonive.com', label: 'gonive.com' },
  { title: 'Visomi Stack', origin: 'https://stack.visomi.dev', label: 'stack.visomi.dev' },
  { title: 'Pixora', origin: 'https://pixora.visomi.dev', label: 'pixora.visomi.dev' },
];

test.use({ viewport: { width: 375, height: 900 } });

for (const locale of ['en', 'es'] as const) {
  const prefix = locale === 'es' ? '/es' : '';
  const projectsPath = `${prefix}/projects/`;
  const visit = locale === 'es' ? 'Visitar' : 'Visit';
  const newTab = locale === 'es' ? '(se abre en una pestaña nueva)' : '(opens in a new tab)';

  test(`home cards link to live sites and case studies in ${locale}`, async ({ page }) => {
    await page.goto(`${prefix}/`);

    const cards = page
      .locator('#works')
      .getByRole('link')
      .filter({ has: page.getByRole('heading', { level: 3 }) });

    for (const { title, origin } of liveProjects) {
      const card = cards.filter({ has: page.getByRole('heading', { name: `${title}:`, level: 3 }) });

      await expect(card).toHaveAttribute('href', `${origin}/${locale}/`);

      await expect(card).toHaveAttribute('target', '_blank');

      await expect(card).toHaveAttribute('rel', 'noopener');

      await expect(card).toContainText(newTab);
    }

    const otherCards = cards.filter({
      hasNot: page.getByRole('heading', { name: /^(Nive|Visomi Stack|Pixora):/, level: 3 }),
    });

    await expect(otherCards).toHaveCount(3);

    const caseStudyCards = await otherCards.all();

    for (const card of caseStudyCards) {
      await expect(card).toHaveAttribute('href', projectsPath);

      await expect(card).not.toHaveAttribute('target');

      await expect(card).not.toHaveAttribute('rel');
    }
  });

  test(`project website links are mobile-sized and open a new tab in ${locale}`, async ({ page }) => {
    await page.goto(projectsPath);

    for (const { title, origin, label } of liveProjects) {
      const project = page
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name: `${title}:`, level: 2 }) });
      const link = project.getByRole('link', { name: `${visit} ${label} ${newTab}`, exact: true });

      await expect(link).toHaveAttribute('href', `${origin}/${locale}/`);

      await expect(link).toHaveAttribute('target', '_blank');

      await expect(link).toHaveAttribute('rel', 'noopener');

      await expect
        .poll(async () => {
          const box = await link.boundingBox();

          return box?.height;
        })
        .toBeGreaterThanOrEqual(44);
    }
  });
}
