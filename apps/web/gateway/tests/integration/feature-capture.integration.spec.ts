import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { expect, it, vi } from 'vitest';

import { initializeObservability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';

import { loadApi } from '../../src/api-module';
import { createGatewayApp } from '../../src/app';
import { loadSite } from '../../src/site-module';

it('labels compiled API and Astro responses without retaining route parameters, queries, or form fields', async () => {
  const spans = new InMemorySpanExporter();
  const observability = initializeObservability({
    service: 'web-gateway',
    version: '0.0.1',
    environment: 'test',
    spanExporter: spans,
    destination: { write: () => undefined },
  });
  const api = await loadApi(new URL('../../../../../dist/apps/web/api/app.js', import.meta.url));
  const site = await loadSite(new URL('../../../../../dist/apps/web/site/server/entry.mjs', import.meta.url));
  const slug = 'synthetic-private-slug';
  const privateInput = 'SYNTHETIC_PRIVATE_FORM';
  const app = createGatewayApp({
    api: {
      ...api,
      // Only the synthetic inherited middleware is needed to exercise denial before dispatch.
      createApp: (options) => api.createApp({ ...options, auth: undefined }),
    },
    site,
    observability,
    auth: {
      middleware: [
        (request, response, next) => {
          if (request.path === '/api/auth/password/sign-in') {
            response.sendStatus(403);
          } else if (request.path === '/api/contact/submissions/123456') {
            response.destroy();
          } else {
            next();
          }
        },
      ],
    },
  });
  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');

    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // The compiled Astro handler accepts only approved hosts, including this ephemeral fixture origin.
    const siteWithOrigin = await loadSite(
      new URL('../../../../../dist/apps/web/site/server/entry.mjs', import.meta.url),
      new URL(origin),
    );

    site.handler = siteWithOrigin.handler;
    vi.stubEnv('CONTACT_API_URL', origin + '/api/contact/submissions');
    const cases = [
      ['GET', '/', 200, 'site.home'],
      ['GET', '/es/journey/', 200, 'site.journey'],
      ['GET', '/projects/', 200, 'site.projects'],
      ['GET', '/resume/', 200, 'site.resume'],
      ['GET', '/es/stack/', 200, 'site.stack'],
      ['GET', '/es/privacy/', 200, 'site.privacy'],
      ['GET', '/contact/', 200, 'site.contact'],
      ['GET', '/es/system-errors/404/', 404, 'site.error_page'],
      ['GET', '/api/system-errors/404/', 404, 'api.unmatched'],
      ['GET', '/%73ite.webmanifest', 200, 'site.asset'],
      ['GET', '/favicon.svg', 200, 'site.asset'],
      ['GET', '/synthetic-missing.js', 404, 'site.unmatched'],
      ['GET', '/site.webmanifest', 200, 'site.asset'],
      ['GET', '/journey-invalid', 301, 'site.redirect'],
      ['GET', '/blog/', 503, 'blog.index'],
      ['GET', '/es/blog/', 503, 'blog.index'],
      ['GET', '/blog/page/2/', 503, 'blog.list'],
      ['GET', '/es/blog/page/2/', 503, 'blog.list'],
      ['GET', '/blog/' + slug + '/', 503, 'blog.article'],
      ['GET', '/es/blog/' + slug + '/', 503, 'blog.article'],
      ['GET', '/blog/rss.xml', 503, 'blog.feed'],
      ['GET', '/es/blog/rss.xml', 503, 'blog.feed'],
      ['GET', '/sitemap.xml', 200, 'blog.sitemap'],
      ['GET', '/api/missing', 404, 'api.unmatched'],
      ['GET', '/app/missing', 404, 'app.unmatched'],
      ['POST', '/api/auth/password/sign-in', 403, 'auth.password.signin'],
      ['POST', '/api/contact/submissions', 422, 'contact.submit'],
    ] as const;

    for (const [method, path, status] of cases) {
      const response = await fetch(origin + path + '?private=' + privateInput, {
        method,
        redirect: 'manual',
        headers: { 'content-type': 'application/json' },
        ...(method === 'POST' ? { body: JSON.stringify({ email: privateInput + '@example.test' }) } : {}),
      });

      expect(response.status, path).toBe(status);

      await response.text();
    }

    await expect(fetch(origin + '/api/contact/submissions/123456')).rejects.toThrow();

    const form = await fetch(origin + '/contact/?_action=contact&private=' + privateInput, {
      method: 'POST',
      headers: { origin },
      body: new URLSearchParams({
        email: 'contact@example.test',
        locale: 'en',
        message: privateInput,
        name: 'Synthetic contact',
        type: 'other',
      }),
    });

    // The real loopback API sees the validated body and then reports unavailable because this fixture has no database.
    expect(form.status).toBe(500);

    await form.text();

    expect(spans.getFinishedSpans().map(({ attributes }) => attributes['operation'])).toEqual([
      ...cases.map(([, , , operation]) => operation),
      'contact.detail',
      'contact.submit',
      'contact.action.submit',
    ]);
    const observed = spans.getFinishedSpans();
    const [denied, invalid, cancelled, loopback, action] = observed.slice(-5);

    expect(denied.attributes).toMatchObject({ outcome: 'rejected', 'error.category': 'forbidden' });
    expect(invalid.attributes).toMatchObject({ outcome: 'rejected', 'error.category': 'invalid_request' });
    expect(cancelled.attributes).toEqual({
      operation: 'contact.detail',
      feature: 'contact',
      outcome: 'cancelled',
      'error.category': 'cancelled',
    });
    expect(action.attributes).toMatchObject({ outcome: 'error', 'error.category': 'internal' });
    expect(loopback.attributes).toMatchObject({ 'http.response.status_code': 503 });
    expect(loopback.spanContext().traceId).not.toBe(action.spanContext().traceId);
    expect(observed.map(({ name }) => name)).toEqual([
      ...cases.map(([, , , operation]) => (operation === 'site.asset' ? 'http.asset' : 'http.request')),
      'http.request',
      'http.request',
      'http.request',
    ]);
    expect(observed.every((span) => span.events.length === 0)).toBe(true);
    const exported = JSON.stringify(observed.map(({ attributes }) => attributes));

    expect(exported).not.toContain(slug);
    expect(exported).not.toMatch(/123456|contact@example/);
    expect(exported).not.toContain(privateInput);
  } finally {
    vi.unstubAllEnvs();
    server.closeAllConnections();

    await new Promise<void>((resolve) => server.close(() => resolve()));

    await observability.shutdown();
  }
});
