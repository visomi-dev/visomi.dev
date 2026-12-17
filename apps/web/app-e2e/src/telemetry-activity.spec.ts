import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { workspaceRoot } from '@nx/devkit';
import { expect, test } from '@playwright/test';

const marker = 'SYNTHETIC_PRIVATE_BROWSER_MARKER';

test('reports reviewed site and Angular navigation with no URLs or opt-in backfill', async ({
  page,
  baseURL,
  browserName,
}) => {
  const events: unknown[] = [];

  page.on('response', (response) => {
    if (response.url().endsWith('/telemetry/activity') && response.status() === 202) {
      events.push(response.request().postDataJSON());
    }
  });

  await page.goto('/es/');

  await page.getByRole('button', { name: 'Compartir', exact: true }).click();

  expect(events).toEqual([]);

  await page.locator('a[href="/es/blog/"]').first().click();

  await expect.poll(() => events).toEqual([{ kind: 'usage', event: 'blog_opened' }]);

  const directory = resolve(workspaceRoot, 'tmp', `browser-fixture-${new URL(baseURL!).port}`);
  const fixture = await readFile(resolve(directory, 'session.json'), 'utf8');
  const { cookies } = JSON.parse(fixture) as { cookies: Record<string, string> };

  await page.context().addCookies([
    {
      name: '__Host-visomi.sid',
      value: encodeURIComponent(cookies[`observabilityOwner-${browserName}`]),
      url: baseURL!,
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
    },
  ]);

  await page.goto('/app/en/admin/dashboard?private=' + marker);

  await expect
    .poll(() => events)
    .toEqual([
      { kind: 'usage', event: 'blog_opened' },
      { kind: 'usage', event: 'app_opened' },
    ]);

  await page.getByRole('link', { name: 'Observability', exact: true }).click();

  await expect
    .poll(() => events)
    .toEqual([
      { kind: 'usage', event: 'blog_opened' },
      { kind: 'usage', event: 'app_opened' },
      { kind: 'usage', event: 'observability_opened' },
    ]);
});

test('times real password verification and keeps the challenge pending until completion', async ({ page, baseURL }) => {
  const activity: Record<string, unknown>[] = [];

  page.on('response', (response) => {
    if (response.url().endsWith('/telemetry/activity') && response.status() === 202) {
      activity.push(response.request().postDataJSON());
    }
  });

  await page.goto('/privacy/');

  await page.getByRole('button', { name: 'Share', exact: true }).click();

  await page.goto('/app/en/admin/auth/sign-in');

  await expect.poll(() => activity).toEqual([{ kind: 'usage', event: 'auth_opened' }]);

  await page.getByLabel('Verified email').fill('owner@example.test');

  await page.getByLabel('Password', { exact: true }).fill('Synthetic password 42!');

  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  const verification = page.getByRole('textbox', { name: 'Verification code' });

  await expect(verification).toBeVisible();

  expect(activity.filter(({ kind }) => kind === 'flow')).toHaveLength(0);
  const directory = resolve(workspaceRoot, 'tmp', `browser-fixture-${new URL(baseURL!).port}`);
  let code = '';

  await expect
    .poll(async () => {
      const value = await readFile(resolve(directory, 'mail.json'), 'utf8').catch(() => '{}');

      code = JSON.parse(value).code ?? '';

      return code;
    })
    .toMatch(/^\d{6}$/);

  await verification.fill(code);

  await expect(page).toHaveURL(/\/admin\/dashboard$/);

  await expect
    .poll(() => activity.filter(({ kind }) => kind === 'flow'))
    .toEqual([
      {
        kind: 'flow',
        flow: 'signin_password',
        outcome: 'success',
        durationMs: expect.any(Number),
      },
    ]);
});

test('reports challenge rejection and restart and discards an attempt across grants', async ({ page }) => {
  const flows: Record<string, unknown>[] = [];

  page.on('response', (response) => {
    if (response.url().endsWith('/telemetry/activity') && response.status() === 202) {
      const activity = response.request().postDataJSON();

      if (activity.kind === 'flow') {
        flows.push(activity);
      }
    }
  });

  await page.route('**/api/auth/password/sign-in', (route) =>
    route.fulfill({ json: { flowId: marker, factor: 'email' } }),
  );

  await page.route('**/api/auth/password/verify', (route) =>
    route.fulfill({ status: 403, json: { error: 'access_denied' } }),
  );

  await page.goto('/privacy/');

  await page.getByRole('button', { name: 'Share', exact: true }).click();

  await page.goto('/app/en/admin/auth/sign-in');

  const challenge = async () => {
    await page.getByLabel('Verified email').fill('owner@example.test');

    await page.getByLabel('Password', { exact: true }).fill(marker);

    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Enter your verification code' })).toBeVisible();
  };
  const restart = page.getByRole('link', { name: 'Start again' });
  const verification = page.getByRole('textbox', { name: 'Verification code' });

  await challenge();

  await verification.fill('123456');

  await expect
    .poll(() => flows)
    .toEqual([
      {
        kind: 'flow',
        flow: 'signin_password',
        outcome: 'error',
        durationMs: expect.any(Number),
      },
    ]);

  await restart.click();

  await challenge();

  await restart.click();

  await expect.poll(() => flows.map(({ outcome }) => outcome)).toEqual(['error', 'cancelled']);

  await challenge();

  await page.evaluate(() => {
    localStorage.setItem('visomi:browser-consent:v1', 'reject');
    window.dispatchEvent(new StorageEvent('storage', { key: 'visomi:browser-consent:v1' }));
    localStorage.setItem('visomi:browser-consent:v1', 'accept:4-3-2-1');
    window.dispatchEvent(new StorageEvent('storage', { key: 'visomi:browser-consent:v1' }));
  });

  await verification.fill('123456');

  await expect(verification).toHaveAttribute('aria-invalid', 'true');

  await restart.click();

  await challenge();

  await restart.click();

  await expect.poll(() => flows.map(({ outcome }) => outcome)).toEqual(['error', 'cancelled', 'cancelled']);

  expect(JSON.stringify(flows)).not.toContain(marker);
});
