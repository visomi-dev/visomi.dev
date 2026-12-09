import { expect, test } from '@playwright/test';

for (const width of [1024, 1152, 1280, 1366, 1440, 1536, 1920]) {
  for (const path of ['/', '/es/']) {
    test(`desktop navbar fits on one line with readable gaps at ${width}px on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      await page.goto(path);

      const menu = page.locator('#desktop-menu');
      const links = menu.locator('a:visible');

      await expect(links).toHaveCount(7);

      await expect(page.locator('#mobile-menu-btn')).toBeHidden();

      await page.evaluate(() => document.fonts.ready);

      const labels = await links.evaluateAll((elements) =>
        elements.map((link) => {
          const text = document.createRange();
          const { left, right } = link.getBoundingClientRect();

          text.selectNodeContents(link);

          return { label: link.textContent?.trim(), lines: text.getClientRects().length, left, right };
        }),
      );

      for (const { label, lines } of labels) {
        expect(lines, label).toBe(1);
      }

      for (const [index, link] of labels.slice(1).entries()) {
        const previous = labels[index];

        expect(link.left - previous.right, `${previous.label} to ${link.label}`).toBeGreaterThanOrEqual(8);
      }

      const { viewportWidth, pageWidth } = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      }));
      const { brandRight, controlsLeft } = await menu.evaluate((element) => ({
        brandRight: element.previousElementSibling!.getBoundingClientRect().right,
        controlsLeft: element.nextElementSibling!.getBoundingClientRect().left,
      }));

      expect(pageWidth).toBeLessThanOrEqual(viewportWidth);
      expect(labels[0].left - brandRight, 'logo to first label').toBeGreaterThanOrEqual(16);
      expect(controlsLeft - labels.at(-1)!.right, 'last label to controls').toBeGreaterThanOrEqual(16);
    });
  }
}
