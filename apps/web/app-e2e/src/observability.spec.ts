import { strictEqual } from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { workspaceRoot } from '@nx/devkit';
import { expect, test, type Page } from '@playwright/test';

import type { ObservabilitySnapshot } from '@visomi-stack/web-shared-observability/lib/jaeger-traces';

const api = '/api/admin/observability';
const snapshots = /\/api\/admin\/observability(?:\?|$)/;
const path = '/app/en/admin/observability';
const traceId = 'b'.repeat(32);
const failureTraceId = 'a'.repeat(32);
const coveredRange = { start: Date.UTC(2026, 11, 16, 19, 45), end: Date.UTC(2026, 11, 16, 20) };
const empty = {
  state: 'ready',
  limited: false,
  backend: { groups: [], failures: [], operations: [], series: [] },
  usage: { groups: [], failures: [] },
  browserErrors: [],
} satisfies ObservabilitySnapshot;

const sample = () =>
  ({
    ...empty,
    browserErrors: [
      {
        at: Date.now() * 1_000,
        application: 'web-app',
        screen: 'admin_observability',
        code: 'request_failed',
        kind: 'TypeError',
        traceId,
      },
    ],
  }) satisfies ObservabilitySnapshot;

const saturated = {
  ...sample(),
  limited: true,
  coveredRange,
  backend: {
    ...empty.backend,
    groups: [
      {
        key: 'operation api.unmatched',
        kind: 'operation',
        name: 'api.unmatched',
        feature: 'api',
        count: 2,
        failed: 2,
        notFound: 0,
        cancelled: 0,
        failureRate: 1,
        p50: 4,
        p95: 5,
      },
    ],
    failures: [
      {
        key: 'operation api.unmatched not_found',
        name: 'api.unmatched',
        feature: 'api',
        category: 'not_found',
        count: 2,
        at: coveredRange.start * 1_000,
        traceId: failureTraceId,
      },
    ],
  },
} satisfies ObservabilitySnapshot;

async function authenticate(page: Page, baseURL: string, browser: string, role = 'observabilityOwner') {
  const file = resolve(workspaceRoot, 'tmp', `browser-fixture-${new URL(baseURL).port}`, 'session.json');
  const content = await readFile(file, 'utf8');
  const { cookies } = JSON.parse(content) as { cookies: Record<string, string> };

  await page.context().addCookies([
    {
      name: '__Host-visomi.sid',
      value: encodeURIComponent(cookies[`${role}-${browser}`]),
      url: baseURL,
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
    },
  ]);
}

test('denies anonymous and non-owner sessions and preserves the localized bookmark redirect', async ({
  page,
  baseURL,
  browserName,
}) => {
  const verifyDenied = async (status: number) => {
    for (const url of [api, api + '/example']) {
      const denied = await page.request.get(url);

      expect(denied.status()).toBe(status);
      expect(denied.headers()['cache-control']).toBe('private, no-store');
    }

    await page.goto(path);

    await expect(page).toHaveURL(/\/admin\/auth\/sign-in$/);
  };

  await verifyDenied(401);

  await authenticate(page, baseURL!, browserName, 'other');

  await verifyDenied(403);

  await authenticate(page, baseURL!, browserName);

  for (const locale of ['en', 'es']) {
    const oldPath = `/app/${locale}/admin/metrics`;
    const response = await page.request.get(oldPath, { maxRedirects: 0, headers: { accept: 'text/html' } });

    expect(response.status()).toBe(302);
    expect(new URL(response.headers()['location'], baseURL).pathname).toBe(`/app/${locale}/admin/observability`);
  }
});

test('loads live traces and runs a synthetic example with and without sharing', async ({
  page,
  baseURL,
  browserName,
}) => {
  await authenticate(page, baseURL!, browserName);

  const activity: unknown[] = [];

  page.on('request', (request) => {
    if (request.url().endsWith('/telemetry/activity') && request.postDataJSON()?.flow === 'telemetry_example') {
      activity.push(request.postDataJSON());
    }
  });

  await page.goto('/app/en/admin/dashboard');

  await page.getByRole('link', { name: 'Observability', exact: true }).click();

  await expect(page).toHaveURL(path);

  await expect(page.getByRole('heading', { name: 'Observability', level: 1 })).toBeVisible();

  const example = page.getByRole('button', { name: 'Run example', exact: true });
  const completed = page.getByText('Example completed.', { exact: true });

  await example.click();

  await expect(completed).toBeVisible();

  expect(activity).toEqual([]);

  await expect
    .poll(async () => {
      const response = await page.request.get(api + '?window=1h&feature=observability&operation=observability.example');
      const data: ObservabilitySnapshot = await response.json();

      expect(response.headers()['cache-control']).toBe('private, no-store');
      expect(response.headers()['vary']).toBe('Cookie');
      expect(JSON.stringify(data)).not.toContain('Synthetic request');

      return data.state === 'ready'
        ? {
            operations: data.backend.groups.map(({ name }) => name),
            activity: data.usage.groups.filter(({ name }) => name === 'telemetry_example'),
          }
        : data;
    })
    .toEqual({ operations: ['observability.example'], activity: [] });

  const filters = page.getByRole('combobox', { name: 'Feature', exact: true });

  await filters.selectOption('observability');

  const drilldown = page.getByRole('combobox', { name: 'Operation', exact: true });

  await expect(drilldown.locator('option[value="observability.example"]')).toBeAttached();

  await expect(drilldown.locator('option[value="observability.snapshot"]')).toBeAttached();

  await drilldown.selectOption('observability.example');

  await page.getByRole('combobox', { name: 'Time window' }).selectOption('1h');

  await expect(drilldown).toHaveValue('observability.example');

  await expect(page.getByRole('img', { name: 'Observability Latency (ms)' })).toBeVisible();

  await expect(drilldown.locator('option[value="observability.snapshot"]')).toBeAttached();

  await page.getByText('View chart data by bucket (UTC)').press('Enter');

  const buckets = page.getByRole('table', { name: /Observability View chart data/ });

  await expect(buckets.getByRole('row')).toHaveCount(13);

  await expect(buckets.getByRole('columnheader', { name: 'Not found', exact: true })).toBeVisible();

  await expect(
    page
      .getByRole('region', { name: 'Backend operations' })
      .getByRole('table', { name: 'Observability' })
      .getByRole('columnheader', { name: 'Not found', exact: true }),
  ).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).analyze();

  expect(accessibility.violations).toEqual([]);

  const readPageMisses = async (): Promise<ObservabilitySnapshot> => {
    const response = await page.request.get(api + '?window=1h&feature=site&operation=site.unmatched');

    return response.json();
  };
  const before = await readPageMisses();

  strictEqual(before.state, 'ready');

  const previousMisses = before.backend.groups[0]?.notFound ?? 0;
  const missingPage = await page.request.get('/synthetic-observability-missing.js');

  expect(missingPage.status()).toBe(404);

  await expect
    .poll(async () => {
      const snapshot = await readPageMisses();

      strictEqual(snapshot.state, 'ready');

      const [group] = snapshot.backend.groups;

      return {
        group,
        failures: snapshot.backend.failures,
        includesNewMiss: group !== undefined && group.notFound > previousMisses && group.notFound === group.count,
      };
    })
    .toMatchObject({
      group: { name: 'site.unmatched', failed: 0, failureRate: 0 },
      failures: [],
      includesNewMiss: true,
    });

  const readApiFailure = async () => {
    const response = await page.request.get(api + '?window=1h&feature=api&operation=api.unmatched');
    const snapshot: ObservabilitySnapshot = await response.json();

    strictEqual(snapshot.state, 'ready');

    return snapshot.backend.failures.find(({ category }) => category === 'not_found');
  };
  const beforeFailure = await readApiFailure();

  for (const suffix of ['first', 'second']) {
    const missing = await page.request.get(`/api/synthetic-observability-${suffix}`);

    expect(missing.status()).toBe(404);
  }

  await expect
    .poll(async () => {
      const failure = await readApiFailure();

      return failure?.count ?? 0;
    })
    .toBeGreaterThanOrEqual((beforeFailure?.count ?? 0) + 2);

  const failure = await readApiFailure();

  expect(failure?.traceId).toMatch(/^[a-f0-9]{32}$/);

  await filters.selectOption('api');

  const apiFailure = page
    .getByRole('region', { name: 'Recent failures' })
    .getByRole('listitem')
    .filter({ hasText: 'api.unmatched' });

  await expect(apiFailure).toHaveCount(1);

  await expect(apiFailure.getByText('Not found', { exact: true })).toBeVisible();

  await expect(apiFailure.getByText(`${failure!.count} occurrences`, { exact: true })).toBeVisible();

  await expect(apiFailure.getByText(failure!.traceId, { exact: true })).toBeVisible();

  await page.evaluate(() => localStorage.setItem('visomi:browser-consent:v1', 'accept:1-2-3-4'));

  await page.reload();

  await example.click();

  await expect
    .poll(() => activity)
    .toEqual([{ kind: 'flow', flow: 'telemetry_example', outcome: 'success', durationMs: expect.any(Number) }]);

  await expect
    .poll(async () => {
      const response = await page.request.get(api + '?window=1h&feature=observability');
      const result: ObservabilitySnapshot = await response.json();

      return result.state === 'ready' && result.usage.groups.some(({ name }) => name === 'telemetry_example');
    })
    .toBe(true);
});

test('renders Spanish mobile reports after hydration with keyboard access and no SSR DTO', async ({
  page,
  baseURL,
  browserName,
}) => {
  await authenticate(page, baseURL!, browserName);

  await page.setViewportSize({ width: 375, height: 812 });

  const miss = { count: 27, notFound: 27, failed: 0, cancelled: 0, failureRate: 0, p50: 4, p95: 5 };
  const emptyBucket = { count: 0, notFound: 0, failed: 0, cancelled: 0, failureRate: 0, p50: null, p95: null };
  const start = coveredRange.start * 1_000;

  await page.route(snapshots, (route) =>
    route.fulfill({
      json: {
        ...saturated,
        backend: {
          ...saturated.backend,
          groups: [
            ...saturated.backend.groups,
            { key: 'operation site.unmatched', kind: 'operation', name: 'site.unmatched', feature: 'site', ...miss },
          ],
          operations: ['api.unmatched', 'site.unmatched'],
          series: [
            {
              feature: 'site',
              buckets: Array.from({ length: 12 }, (_, index) => ({
                at: start + index * 75_000_000,
                ...(index === 0 ? miss : emptyBucket),
              })),
            },
          ],
        } satisfies Extract<ObservabilitySnapshot, { state: 'ready' }>['backend'],
      },
    }),
  );

  const response = await page.goto('/app/es/admin/observability');
  const html = await response!.text();

  expect(response!.headers()['cache-control']).toContain('no-store');
  expect(html).toContain('Observabilidad');
  expect(html).not.toContain(traceId);
  expect(html).not.toContain('browserErrors');
  expect(html).not.toContain('admin/observability?window');

  await expect(page.getByRole('heading', { name: 'Observabilidad', level: 1 })).toBeVisible();

  const operations = page.getByRole('region', { name: 'Operaciones del servidor' });
  const site = operations.getByRole('table', { name: 'Sitio web' });
  const operationRow = site.getByRole('row').filter({ hasText: 'site.unmatched' });

  await expect(site.getByRole('columnheader', { name: 'No encontrado', exact: true })).toBeVisible();

  await expect(operationRow.getByRole('cell')).toHaveText(['27', '27', '—', '0', '4', '5']);

  const failures = page.getByRole('region', { name: 'Fallas recientes' }).getByRole('listitem');

  await expect(failures).toHaveCount(1);

  await expect(failures.getByText('No encontrado', { exact: true })).toBeVisible();

  await expect(failures.getByText('2 ocurrencias', { exact: true })).toBeVisible();

  await expect(failures.getByText(failureTraceId, { exact: true })).toBeVisible();

  await expect(page.getByText(/La consulta alcanzó el límite de búsqueda/)).toBeVisible();

  await expect(page.getByText(/Intervalo cubierto \(UTC\).*19:45:00.*20:00:00/)).toBeVisible();

  const gaps = await operations.evaluate((element) => {
    const apiTable = element.querySelector('table[aria-labelledby="observability-operations-api"]')!;
    const siteTitle = element.querySelector('#observability-operations-site')!;
    const siteTable = element.querySelector('table[aria-labelledby="observability-operations-site"]')!;

    return {
      betweenGroups: siteTitle.getBoundingClientRect().top - apiTable.getBoundingClientRect().bottom,
      beforeTable: siteTable.getBoundingClientRect().top - siteTitle.getBoundingClientRect().bottom,
    };
  });

  expect(gaps.beforeTable).toBeGreaterThan(0);
  expect(gaps.betweenGroups).toBeGreaterThan(gaps.beforeTable);

  await page.getByText('Ver datos de la gráfica por intervalo (UTC)', { exact: true }).press('Enter');

  const buckets = page.getByRole('table', { name: /Sitio web Ver datos de la gráfica/ });

  await expect(buckets.getByRole('columnheader', { name: 'No encontrado', exact: true })).toBeVisible();

  await expect(buckets.getByRole('row').nth(1).getByRole('cell')).toHaveText(['27', '27', '0', '—', '4', '5']);

  await expect(buckets.getByRole('rowheader').first()).toHaveText(/19:45:00/);

  await expect(buckets.getByRole('rowheader').last()).toHaveText(/19:58:45/);

  const rate = page.getByRole('img', { name: 'Sitio web Tasa de fallas' });

  await expect(rate).toBeVisible();

  await expect(rate.locator('circle')).toHaveCount(0);

  const report = page.locator('details').filter({ hasText: traceId });
  const summary = report.locator('summary');

  await expect(summary).toBeVisible();

  await summary.press('Enter');

  await expect(report.getByText(traceId, { exact: true })).toBeVisible();

  await expect(summary).toBeFocused();

  await summary.press('Space');

  await expect(report.getByText(traceId, { exact: true })).toBeHidden();

  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  const accessibility = await new AxeBuilder({ page }).analyze();

  expect(accessibility.violations).toEqual([]);
});

test('ignores stale filter responses after the owner changes selections', async ({ page, baseURL, browserName }) => {
  await authenticate(page, baseURL!, browserName);

  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route(/\/api\/admin\/observability\?window=24h$/, async (route) => {
    await pending;

    await route.fulfill({ json: saturated }).catch(() => undefined);
  });

  await page.route(/\/api\/admin\/observability\?window=48h$/, (route) => route.fulfill({ json: empty }));

  const old = page.waitForRequest((request) => request.url().includes('window=24h'));

  try {
    await page.goto(path);

    await old;

    await page.getByRole('combobox', { name: 'Time window' }).selectOption('48h');

    await expect(page.getByText('No matching backend traces in this window.')).toBeVisible();
  } finally {
    release();
  }

  await page.unrouteAll({ behavior: 'wait' });

  await expect(page.getByText('No browser error reports in this window.')).toBeVisible();

  await expect(page.getByText(/query reached its search limit/)).toBeHidden();
});

test('shows disabled, empty, saturated and failed query states', async ({ page, baseURL, browserName }) => {
  await authenticate(page, baseURL!, browserName);

  let state: ObservabilitySnapshot = { state: 'disabled' };

  await page.route(snapshots, (route) =>
    route.fulfill({ status: state.state === 'query_error' ? 502 : 200, json: state }),
  );

  await page.goto(path);

  await expect(page.getByText('Jaeger querying is disabled.')).toBeVisible();

  const refresh = page.getByRole('button', { name: 'Refresh' });

  state = empty;

  await refresh.click();

  await expect(page.getByText('No matching backend traces in this window.')).toBeVisible();

  await expect(page.getByText('No matching browser activity in this window.')).toBeVisible();

  await expect(page.getByText('No browser error reports in this window.')).toBeVisible();

  state = saturated;

  await refresh.click();

  const warning = page.getByRole('status').filter({ hasText: 'The query reached its search limit.' });

  await expect(warning).toBeVisible();

  await expect(warning).toContainText('Covered range (UTC) Dec 16, 2026, 7:45:00 PM – Dec 16, 2026, 8:00:00 PM');

  const failures = page.getByRole('region', { name: 'Recent failures' }).getByRole('listitem');

  await expect(failures).toHaveCount(1);

  await expect(failures.getByText('Not found', { exact: true })).toBeVisible();

  await expect(failures.getByText('2 occurrences', { exact: true })).toBeVisible();

  await expect(failures.locator('time')).toHaveAttribute('datetime', '2026-12-16T19:45:00.000Z');

  await expect(failures.getByText(failureTraceId, { exact: true })).toBeVisible();

  state = { ...empty, limited: true, coveredRange: null };

  await refresh.click();

  await expect(page.getByText('No complete time interval is available.')).toBeVisible();

  await expect(failures).toHaveCount(0);

  // Both a partial upstream stream and an upstream failure use the same fixed public error DTO.
  state = { state: 'query_error' };

  await refresh.click();

  await expect(page.getByRole('alert').filter({ hasText: 'The Jaeger query failed.' })).toBeVisible();
});

test('clears an open snapshot when the owner session is revoked', async ({ page, baseURL, browserName }) => {
  await authenticate(page, baseURL!, browserName, 'observabilityRevokedOwner');

  await page.route(snapshots, (route) => route.fulfill({ json: sample() }), { times: 1 });

  await page.goto(path);

  const report = page.locator('details').filter({ hasText: traceId });

  await report.locator('summary').click();

  await expect(report.getByText(traceId, { exact: true })).toBeVisible();

  const auth = await page.request.get('/api/auth/session');
  const { csrfToken } = await auth.json();
  const revoked = await page.request.post('/api/auth/logout', {
    data: {},
    headers: { 'x-csrf-token': csrfToken, origin: new URL(page.url()).origin },
  });

  expect(revoked.status()).toBe(204);

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page).toHaveURL(/\/admin\/auth\/sign-in$/);

  await expect(page.getByText(traceId, { exact: true })).toHaveCount(0);
});
