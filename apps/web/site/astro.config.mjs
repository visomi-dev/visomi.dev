import { fileURLToPath } from 'node:url';

import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

const base = process.env.BASE_URL ?? '/';
const standalonePreview = process.env.WEBSITE_PREVIEW === 'true';
const output = process.env.WEBSITE_OUTPUT_MODE === 'static' ? 'static' : 'server';
const site = process.env.SITE_URL ?? 'https://visomi.dev';
const publicUrl = new URL(site);

export default defineConfig({
  logger: { entrypoint: new URL('./src/logger.mjs', import.meta.url) },
  actions:
    output === 'server'
      ? {
          rpc: false,
        }
      : undefined,
  adapter: node({
    mode: standalonePreview ? 'standalone' : 'middleware',
  }),
  base,
  output,
  // Preview owns its own output so it can serve assets without replacing the gateway middleware build.
  outDir: standalonePreview ? '../../../dist/apps/web/site-preview' : '../../../dist/apps/web/site',
  publicDir: './public',
  srcDir: './src',
  site,
  // Restore the public HTTPS origin behind ingress without trusting arbitrary forwarded hosts.
  security: {
    allowedDomains: [{ hostname: publicUrl.hostname, protocol: publicUrl.protocol.slice(0, -1), port: publicUrl.port }],
  },
  build: { inlineStylesheets: 'never' },
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'es'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  vite: {
    resolve: {
      tsconfigPaths: true,
      // Astro component IDs are not TypeScript files; resolve the same source library explicitly.
      alias: {
        '@visomi-stack/web-shared-observability': fileURLToPath(
          new URL('../../../libs/web/shared/observability/src', import.meta.url),
        ),
        '@visomi-stack/web-frontend-ui': fileURLToPath(new URL('../../../libs/web/frontend/ui/src', import.meta.url)),
      },
    },
    build: { assetsInlineLimit: 0, sourcemap: 'hidden' },
    plugins: [tailwindcss()],
  },
});
