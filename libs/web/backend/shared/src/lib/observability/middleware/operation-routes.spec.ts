import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import express from 'express';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { expect, it } from 'vitest';

import { initializeObservability } from '../lib/observability';

import { httpObservability } from './http';
import { applicationOperation, browserOperationRoutes, operationRoutes } from './operation-routes';

it('matches reviewed methods and templates before a handler and hands malformed URLs back to the application', async () => {
  const spans = new InMemorySpanExporter();
  const telemetry = initializeObservability({
    service: 'web-api',
    version: '0.0.1',
    destination: { write: () => undefined },
    spanExporter: spans,
  });
  const app = express();

  app.use(httpObservability(telemetry), browserOperationRoutes);
  app.use(
    '/api',
    operationRoutes(
      [
        ['GET', '/contact/submissions/:id', 'contact.detail'],
        ['POST', '/contact/submissions', 'contact.submit'],
      ],
      'api.unmatched',
    ),
  );
  app.use((_request, response) => response.sendStatus(403));
  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');

    const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const cases = [
      ['GET', '/api/contact/submissions/synthetic?private=secret', 'contact.detail'],
      ['HEAD', '/api/contact/submissions/synthetic', 'contact.detail'],
      ['POST', '/api/contact/submissions', 'contact.submit'],
      ['DELETE', '/api/contact/submissions/synthetic', 'api.unmatched'],
      ['GET', '/api/contact/submissions/%zz', 'api.unmatched'],
      ['GET', '/telemetry/config', 'observability.browser.config'],
      ['POST', '/telemetry/activity', 'observability.browser.activity'],
    ] as const;

    for (const [method, path] of cases) {
      const response = await fetch(origin + path, { method });

      expect(response.status).toBe(403);

      await response.text();
    }

    expect(spans.getFinishedSpans().map(({ attributes }) => attributes['operation'])).toEqual(
      cases.map(([, , operation]) => operation),
    );
  } finally {
    server.closeAllConnections();

    await new Promise<void>((resolve) => server.close(() => resolve()));

    await telemetry.shutdown();
  }
});

it.each([
  ['/app/es/admin/auth/sign-in', 'auth.owner.render'],
  ['/app/en/admin/dashboard', 'app.contacts.render'],
  ['/app/en/admin/contacts/synthetic', 'app.contact.render'],
  ['/app/es/admin/visits/', 'app.visits.render'],
  ['/app/en/admin/observability', 'app.observability.render'],
  ['/app/en/admin/future', 'app.unmatched'],
  ['/app/en/missing', 'app.unmatched'],
])('classifies %s as %s', (path, operation) => {
  expect(applicationOperation(path)).toBe(operation);
});
