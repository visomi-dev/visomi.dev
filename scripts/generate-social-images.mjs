import { access, copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { launch } from 'puppeteer-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const tmpDir = resolve(rootDir, 'tmp', 'og-images');

const SOCIAL_IMAGE_WIDTH = 1200;
const SOCIAL_IMAGE_HEIGHT = 630;

const locales = ['en', 'es'];
const livePages = ['stack', 'blog'];
const pages = ['home', 'journey', 'projects', 'resume', 'contact', ...livePages];
const selectedPages = process.argv.slice(2);
const siteOrigin = new URL(process.env['SOCIAL_IMAGE_SITE_URL'] ?? 'http://127.0.0.1:4200');

if (selectedPages.some((page) => !pages.includes(page))) {
  throw new Error(`Choose from ${pages.join(', ')}`);
}

if (siteOrigin.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(siteOrigin.hostname)) {
  throw new Error('Social images must use a local site');
}

const chromiumPathCandidates = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome-stable'];

const findChromium = async () => {
  for (const candidate of chromiumPathCandidates) {
    try {
      await access(candidate);

      return candidate;
    } catch {
      continue;
    }
  }

  throw new Error('Chromium not found');
};

const renderLivePreview = async (page, locale, route) => {
  const path = `${locale === 'es' ? '/es' : ''}/${route}/`;
  const response = await fetch(new URL(path, siteOrigin));

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }

  const source = await response.text();
  const html = await readFile(resolve(__dirname, 'social-image-preview.html'), 'utf8');
  const isotype = await readFile(resolve(rootDir, 'assets/brand/isotype.svg'));

  await page.setContent(html);

  await page.evaluate(
    ({ source, locale, logo }) => {
      const head = new DOMParser().parseFromString(source, 'text/html').head;
      const title = head.querySelector('title')?.textContent?.replace(/^visomi\.dev\s*\|\s*/, '');
      const description = head.querySelector('meta[name="description"]')?.content;

      if (!title || !description) {
        throw new Error('Social image metadata is missing');
      }

      document.documentElement.lang = locale;
      document.querySelector('h1').textContent = title;
      document.querySelector('#description').textContent = description;
      document.querySelector('img').src = logo;
    },
    { source, locale, logo: `data:image/svg+xml;base64,${isotype.toString('base64')}` },
  );

  await page.evaluate(() => document.querySelector('img').decode());
};

const generateImages = async () => {
  let executablePath = process.env['PUPPETEER_EXECUTABLE_PATH'];

  if (!executablePath) {
    const detectedPath = await findChromium();

    executablePath = detectedPath;
  }

  console.log(`[ generate ] using Chromium at ${executablePath}`);

  const browser = await launch({
    executablePath,
    args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-setuid-sandbox'],
    headless: true,
  });

  try {
    let count = 0;

    for (const locale of locales) {
      for (const page of selectedPages.length ? selectedPages : pages) {
        const previewDir = resolve(rootDir, 'apps', 'web', 'app', 'public', 'social-image-previews', locale);
        const previewPath = resolve(previewDir, `${page}.html`);
        const outDir = resolve(tmpDir, locale);
        const outPath = resolve(outDir, `${page}.png`);
        const publicDir = resolve(rootDir, 'apps', 'web', 'site', 'public', 'images', 'seo', locale);
        const publicPath = resolve(publicDir, `${page}.png`);
        const distDir = resolve(rootDir, 'dist', 'apps', 'web', 'site', 'client', 'images', 'seo', locale);
        const distPath = resolve(distDir, `${page}.png`);

        await mkdir(outDir, { recursive: true });

        await mkdir(publicDir, { recursive: true });

        await mkdir(distDir, { recursive: true });

        const page2 = await browser.newPage();

        try {
          await page2.setViewport({ deviceScaleFactor: 1, width: SOCIAL_IMAGE_WIDTH, height: SOCIAL_IMAGE_HEIGHT });

          if (livePages.includes(page)) {
            await renderLivePreview(page2, locale, page);
          } else {
            const preview = await readFile(previewPath, 'utf8');

            await page2.setContent(preview, { waitUntil: 'networkidle0' });
          }

          await page2.screenshot({ path: outPath, type: 'png' });
        } finally {
          await page2.close();
        }

        await copyFile(outPath, publicPath);

        await copyFile(outPath, distPath);

        count++;
        console.log(`[ generate ] ${locale}/${page} -> ${publicPath}`);
      }
    }
    console.log(`[ generate ] done — ${count} images generated`);
  } finally {
    await browser.close();
  }
};

generateImages().catch((err) => {
  console.error('[ generate ] failed:', err);
  process.exit(1);
});
