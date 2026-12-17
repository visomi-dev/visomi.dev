import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import express from 'express';

import { initializeObservability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import { httpObservability } from '@visomi-stack/web-backend-shared/lib/observability/middleware/http';
import { socialImagePageInput, socialImageWebsiteInput } from '@visomi.dev/shared-social-images/validation';

import { createSocialImageRuntime } from './social-images';

const boundary = vi.hoisted(() => ({
  errors: [] as ((error: Error) => void)[],
  waiting: vi.fn(),
  add: vi.fn(),
  close: vi.fn(),
  eventsClose: vi.fn(),
  state: vi.fn(),
  retry: vi.fn(),
  finished: vi.fn(),
  promote: vi.fn(),
  read: vi.fn(),
}));

vi.mock('bullmq', () => ({
  Queue: class {
    getWaitingCount = boundary.waiting;
    add = boundary.add;
    close = boundary.close;

    on(_event: string, handler: (error: Error) => void) {
      boundary.errors.push(handler);

      return this;
    }
  },
  QueueEvents: class {
    close = boundary.eventsClose;

    on(_event: string, handler: (error: Error) => void) {
      boundary.errors.push(handler);

      return this;
    }
  },
}));
vi.mock('@visomi.dev/shared-social-images/promotion', () => ({ promoteSocialImageRun: boundary.promote }));
vi.mock('@visomi.dev/shared-social-images/paths', () => ({ readSocialImageManifest: boundary.read }));
beforeEach(() => {
  vi.resetAllMocks();
  boundary.errors.length = 0;
  vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:1');
  vi.stubEnv('SOCIAL_IMAGE_INTERNAL_TOKEN', 'synthetic-internal-token-32-bytes-long');
  boundary.waiting.mockResolvedValue(0);
  boundary.state.mockResolvedValue('completed');
  boundary.add.mockResolvedValue({
    id: 'synthetic-id',
    getState: boundary.state,
    retry: boundary.retry,
    waitUntilFinished: boundary.finished,
  });
  boundary.finished.mockResolvedValue({ runId: 'synthetic-run' });
  boundary.promote.mockResolvedValue({ copied: [] });
  boundary.read.mockResolvedValue({ runId: 'synthetic-run' });
});
afterEach(() => vi.unstubAllEnvs());

async function fixture(carryTrace = true) {
  const spans = new InMemorySpanExporter();
  const observability = initializeObservability({
    service: 'web-gateway',
    version: '0.0.1',
    spanExporter: spans,
    destination: { write: () => undefined },
  });
  const runtime = createSocialImageRuntime(carryTrace ? observability : undefined);
  const app = express();

  app.use(httpObservability(observability), runtime.router);
  const server = app.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    origin,
    spans: () => spans.getFinishedSpans(),
    async close() {
      server.closeAllConnections();

      await new Promise<void>((done) => server.close(() => done()));

      await runtime.close();

      await observability.shutdown();
    },
  };
}
const headers = { authorization: 'Bearer synthetic-internal-token-32-bytes-long', 'content-type': 'application/json' };
const data = { runId: 'synthetic-run', target: { locale: 'en', page: 'home' } };

it('fails closed without Redis or a sufficiently strong internal secret', async () => {
  vi.stubEnv('REDIS_URL', '');
  expect(() => createSocialImageRuntime()).toThrow('social_images_unavailable');
  vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:1');
  for (const secret of [undefined, '', 'short', 'synthetic-internal-token-32-bytes-long']) {
    vi.stubEnv('SOCIAL_IMAGE_INTERNAL_TOKEN', secret);
    const app = await fixture();

    try {
      for (const token of ['', 'bad', 'é'.repeat(37), 'x'.repeat('synthetic-internal-token-32-bytes-long'.length)]) {
        const response = await fetch(app.origin + '/page', {
          method: 'POST',
          headers: token ? { authorization: `Bearer ${token}` } : {},
        });

        expect(response.status).toBe(403);
        expect(response.headers.get('cache-control')).toBe('no-store');
      }
      expect(app.spans()).toHaveLength(4);

      for (const span of app.spans()) {
        expect(span.attributes).toEqual({
          operation: 'social_images.page.enqueue',
          feature: 'social_images',
          outcome: 'rejected',
          'error.category': 'forbidden',
          'http.response.status_code': 403,
        });
      }
    } finally {
      await app.close();
    }
  }
});
it('validates inputs, caps backlog and maps all queue failures to a fixed private response', async () => {
  const app = await fixture();

  const diagnostic = vi.spyOn(console, 'error');

  for (const handler of boundary.errors) {
    handler(new Error('SYNTHETIC_PRIVATE_REDIS'));
  }
  expect(diagnostic).not.toHaveBeenCalled();
  diagnostic.mockRestore();

  try {
    for (const [path, input] of [
      ['/page', {}],
      ['/page?wait=invalid', data],
      ['/website', { targets: Array(11).fill(data.target) }],
    ]) {
      const response = await fetch(app.origin + path, { method: 'POST', headers, body: JSON.stringify(input) });

      expect(response.status).toBe(400);
    }
    boundary.waiting.mockResolvedValueOnce(20);
    const full = await fetch(app.origin + '/page', { method: 'POST', headers, body: JSON.stringify(data) });

    expect(full.status).toBe(429);
    boundary.waiting.mockRejectedValueOnce(new Error('SYNTHETIC_PRIVATE_CONNECTION'));
    const unavailable = await fetch(app.origin + '/page', { method: 'POST', headers, body: JSON.stringify(data) });

    expect(unavailable.status).toBe(503);
    const awaitedResult1 = await unavailable.json();

    expect(awaitedResult1).toEqual({ error: 'social_images_unavailable' });
    boundary.waiting.mockImplementationOnce(() => new Promise(() => undefined));
    const started = Date.now();
    const stalled = await fetch(app.origin + '/page', { method: 'POST', headers, body: JSON.stringify(data) });

    expect(stalled.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(5000);
  } finally {
    await app.close();
  }
});
it('keeps explicit runs idempotent, supports enqueue-only calls and retries failed jobs before promotion', async () => {
  const app = await fixture();

  try {
    const queued = await fetch(app.origin + '/page?wait=false', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    expect(queued.status).toBe(202);
    const awaitedResult2 = await queued.json();

    expect(awaitedResult2).toEqual({ jobId: 'synthetic-id', queued: true });
    const [enqueue] = app.spans();

    const [, payload, options] = boundary.add.mock.calls[0];

    expect(JSON.stringify(payload)).toBe(JSON.stringify(data));
    expect(socialImagePageInput.parse(payload)).toEqual(data);
    expect(JSON.parse(options.telemetry.metadata)).toEqual({
      traceId: enqueue.spanContext().traceId,
      spanId: enqueue.spanContext().spanId,
      requestId: queued.headers.get('x-request-id'),
      version: 1,
    });
    const duplicate = await fetch(app.origin + '/page?wait=false', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    expect(duplicate.status).toBe(202);
    expect(boundary.add.mock.calls[0][2].jobId).toBe(boundary.add.mock.calls[1][2].jobId);
    expect(options.telemetry.metadata).not.toBe(boundary.add.mock.calls[1][2].telemetry.metadata);
    boundary.state.mockResolvedValueOnce('failed');
    const generated = await fetch(app.origin + '/website', {
      method: 'POST',
      headers,
      body: JSON.stringify({ targets: [data.target] }),
    });

    expect(generated.status).toBe(200);
    expect(boundary.retry).toHaveBeenCalledOnce();
    expect(boundary.add).toHaveBeenLastCalledWith(
      'generate-website-social-images',
      expect.objectContaining({ runId: expect.any(String) }),
      expect.objectContaining({ attempts: 3, removeOnFail: { count: 100 } }),
    );
    const websitePayload = boundary.add.mock.lastCall![1];

    expect(socialImageWebsiteInput.parse(websitePayload)).toEqual({
      targets: [data.target],
      runId: expect.any(String),
    });
  } finally {
    await app.close();
  }
  expect(boundary.close).toHaveBeenCalledOnce();
  expect(boundary.eventsClose).toHaveBeenCalledOnce();
});
it('protects manifest and promotion paths and sanitizes missing or failed storage operations', async () => {
  const app = await fixture();

  try {
    const invalid = await fetch(app.origin + '/runs/bad.id', { headers });

    expect(invalid.status).toBe(400);
    const manifest = await fetch(app.origin + '/runs/synthetic-run', { headers });

    expect(manifest.status).toBe(200);
    boundary.read.mockRejectedValueOnce(new Error('private path'));
    const missing = await fetch(app.origin + '/runs/missing', { headers });

    expect(missing.status).toBe(404);
    const invalidPromotion = await fetch(app.origin + '/runs/bad.id/promote', { method: 'POST', headers });

    expect(invalidPromotion.status).toBe(400);
    const promoted = await fetch(app.origin + '/runs/synthetic-run/promote', { method: 'POST', headers });

    expect(promoted.status).toBe(200);
    boundary.promote.mockRejectedValueOnce(new Error('private path'));
    const failed = await fetch(app.origin + '/runs/missing/promote', { method: 'POST', headers });

    expect(failed.status).toBe(503);
    const spans = app.spans().map(({ attributes }) => attributes);

    expect(spans.map(({ operation }) => operation)).toEqual([
      'social_images.run.read',
      'social_images.run.read',
      'social_images.run.read',
      'social_images.run.promote',
      'social_images.run.promote',
      'social_images.run.promote',
    ]);
    expect(spans.map((attributes) => attributes['error.category'])).toEqual([
      'invalid_request',
      'none',
      'not_found',
      'invalid_request',
      'none',
      'unavailable',
    ]);
    expect(JSON.stringify(spans)).not.toMatch(/synthetic-run|private path|bad\.id/);
  } finally {
    await app.close();
  }
});

it('keeps the original queue payload when the internal route has no trace runtime', async () => {
  const app = await fixture(false);

  try {
    const queued = await fetch(app.origin + '/page?wait=false', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    expect(queued.status).toBe(202);
    expect(boundary.add.mock.calls[0][1]).toEqual(data);
    expect(boundary.add.mock.calls[0][2]).not.toHaveProperty('telemetry');
  } finally {
    await app.close();
  }
});
