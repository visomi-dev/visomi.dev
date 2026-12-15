// @vitest-environment node

import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

it('requires security.txt to be renewed at least 30 days before expiration', () => {
  const text = readFileSync(new URL('../../public/.well-known/security.txt', import.meta.url), 'utf8');
  const expiration = /^Expires: (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)$/m.exec(text)?.[1];
  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  expect(expiration).toBeDefined();
  expect(
    Date.parse(expiration!) - Date.now(),
    'Renew security.txt in apps/web/site/public/.well-known/',
  ).toBeGreaterThanOrEqual(30 * millisecondsPerDay);
});
