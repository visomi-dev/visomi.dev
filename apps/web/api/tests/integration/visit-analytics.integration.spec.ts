import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import express from 'express';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { testPostgres } from '@visomi-stack/dev-testing/lib/postgres';

import { createVisitAnalytics, type VisitAnalytics } from '@visomi-stack/web-backend-shared/lib/analytics/visits';

import { authenticationFixture } from './support/auth';

describe('PostgreSQL visit analytics', () => {
  const origin = 'https://synthetic.example.test';
  let postgres: Awaited<ReturnType<typeof testPostgres>> | undefined;
  let pool: Pool | undefined;

  beforeAll(async () => {
    const started = await testPostgres();

    postgres = started;
    pool = new Pool({ connectionString: postgres.url, options: '-c DateStyle=German' });
  }, 60_000);

  afterAll(async () => {
    await pool?.end();

    await postgres?.stop();
  }, 60_000);

  it('records bounded anonymous page views, survives a new receiver and expires old daily counts', async () => {
    const options = { enabled: true, pool: pool!, site: 'synthetic', origin, pages: ['home', 'docs'] };
    const service = createVisitAnalytics(options);

    await withReceiver(service, async (url) => {
      const send = (body: unknown, headers: Record<string, string> = {}) =>
        fetch(url, {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json', ...headers },
          body: JSON.stringify(body),
        });

      const status = await fetch(url + '/config');

      const config = await status.json();

      expect(config).toEqual({ enabled: true });
      expect(status.headers.get('cache-control')).toBe('no-store');
      const empty = await service.summary(7);

      expect(empty).toMatchObject({ state: 'ready', days: [] });

      await pool!.query(`INSERT INTO site_visit_days (site, day, page, locale, views)
      VALUES ('synthetic', (now() AT TIME ZONE 'UTC')::date - 90, 'home', 'en', 90),
             ('synthetic', (now() AT TIME ZONE 'UTC')::date - 8, 'home', 'en', 4),
             ('separate-site', (now() AT TIME ZONE 'UTC')::date, 'home', 'en', 100)`);

      const page = { page: 'home', locale: 'en' };

      const responses = await Promise.all([
        send(page),
        send(page),
        send({ page: 'docs', locale: 'es' }),
        send({ page: 'unknown', locale: 'en' }),
        send({ ...page, url: '/private?token=synthetic' }),
        send(page, { origin: 'https://denied.example.test' }),
        send(page, { 'sec-gpc': '1' }),
      ]);

      expect(responses.map(({ status }) => status)).toEqual([204, 204, 204, 400, 400, 403, 204]);
      const restarted = createVisitAnalytics(options);

      try {
        const summary = await restarted.summary(7);
        const isoDay = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);

        expect(summary).toMatchObject({
          state: 'ready',
          firstDay: isoDay,
          days: [
            { day: isoDay, page: 'docs', locale: 'es', views: 1 },
            { day: isoDay, page: 'home', locale: 'en', views: 2 },
            { day: isoDay, page: 'home', locale: 'en', views: 4 },
          ],
        });
      } finally {
        restarted.close();
      }

      const history = await pool!.query('SELECT views::integer AS views FROM site_visit_days ORDER BY views');

      expect(history.rows.map((row) => row.views)).toEqual([1, 2, 4, 100]);
    });
  });
});

async function withReceiver(service: VisitAnalytics, check: (url: string) => Promise<void>): Promise<void> {
  const app = express();

  app.use(service.router);
  const server = createServer(app);

  server.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    await check(url);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));

    service.close();
  }
}

describe('owner-only visit analytics', () => {
  const summary = vi.fn((period: 7 | 30) =>
    Promise.resolve({ state: 'ready' as const, period, firstDay: '2026-11-17', days: [] }),
  );
  const fixture = authenticationFixture({ visits: { summary } });

  it('denies anonymous users and non-owners, and supports only the reviewed periods', async () => {
    const url = fixture.origin + '/api/private/visits';
    const outsider = await fixture.signup();
    const request = (period: string, cookie?: string) =>
      fetch(url + '?period=' + period, { headers: cookie ? { cookie } : undefined });

    const anonymous = await request('7');
    const denied = await request('7', outsider.browser.cookie);

    expect(anonymous.status).toBe(401);
    expect(denied.status).toBe(403);
    const owner = await fixture.signup('owner@example.test');

    const invalid = await request('1', owner.browser.cookie);

    expect(invalid.status).toBe(400);
    for (const period of ['7', '30']) {
      const response = await request(period, owner.browser.cookie);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toContain('no-store');
    }
    expect(summary.mock.calls).toEqual([[7], [30]]);
  });
});

describe('unconfigured owner visit analytics', () => {
  const fixture = authenticationFixture();

  it('returns a private disabled state when no visit store is configured', async () => {
    const owner = await fixture.signup('owner@example.test');
    const response = await fetch(fixture.origin + '/api/private/visits?period=7', {
      headers: { cookie: owner.browser.cookie },
    });
    const summary = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(summary).toEqual({ state: 'disabled' });
  });
});
