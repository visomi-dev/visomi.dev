import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { traceSearches } from '@visomi-stack/web-shared-observability/lib/jaeger-traces';

import { syntheticFailureTraceId, syntheticJaegerTrace, syntheticTraceMarker } from '../support/jaeger';

import { authenticationFixture, password } from './support/auth';

const path = '/api/admin/observability';
const upstream = 'http://127.0.0.1:16686';
const credentials = { JAEGER_QUERY_USERNAME: 'synthetic', JAEGER_QUERY_PASSWORD: 'query' };

describe('owner observability dashboard', () => {
  let mode: 'data' | 'empty' | 'partial' | 'oversize' | 'failed' = 'data';
  const requests: { url: URL; headers: Headers }[] = [];

  beforeAll(() => {
    vi.stubEnv('JAEGER_QUERY_URL', upstream);
    for (const [name, value] of Object.entries(credentials)) {
      vi.stubEnv(name, value);
    }

    const fetchHttp = globalThis.fetch;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (!(input instanceof URL) || input.origin !== upstream) {
        return fetchHttp(input, init);
      }

      requests.push({ url: input, headers: new Headers(init?.headers) });
      const operation = input.searchParams.get('query.operationName')!;
      const end = Date.parse(input.searchParams.get('query.startTimeMax')!);
      const message = JSON.stringify(syntheticJaegerTrace(operation, end - 1_000));

      switch (mode) {
        case 'empty':
          return Response.json({ error: { message: 'No traces found' } }, { status: 404 });
        case 'partial':
          return new Response(message + '\n' + JSON.stringify({ error: { message: syntheticTraceMarker } }));
        case 'oversize':
          return new Response(' '.repeat(2 * 1024 * 1024 + 1));
        case 'failed':
          return new Response(syntheticTraceMarker, { status: 500 });
        default:
          return ['http.request', 'job.execute', 'frontend.flow', 'frontend.error'].includes(operation)
            ? new Response(message)
            : Response.json({ result: {} });
      }
    });
  });

  const auth = authenticationFixture();

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('uses verified owner access, validates selections and only returns allowlisted sampled data', async () => {
    const ownerEmail = 'owner@example.test';
    const owner = await auth.client();
    const signup = await owner.call('POST', '/password/sign-up', { email: ownerEmail, password });
    const outsider = await auth.signup();
    const call = (suffix = '', cookie?: string) =>
      fetch(auth.origin + path + suffix, { headers: cookie ? { cookie } : undefined });

    for (const [cookie, status] of [
      [undefined, 401],
      [outsider.browser.cookie, 403],
      [owner.cookie, 403],
    ] as const) {
      for (const suffix of ['?window=invalid', '/example']) {
        const denied = await call(suffix, cookie);

        expect(denied.status).toBe(status);
        expect(denied.headers.get('cache-control')).toBe('private, no-store');
        expect(denied.headers.get('vary')).toBe('Cookie');
      }
    }

    const verified = await owner.call('POST', '/email/verify', {
      flowId: signup.data.flowId,
      code: auth.lastCode(ownerEmail),
    });

    expect(verified.data.access).toBe('full');
    const challenge = await auth.client();
    const pending = await challenge.call('POST', '/password/sign-in', { email: ownerEmail, password });

    expect(pending.status).toBe(202);
    const challengeSnapshot = await call('', challenge.cookie);
    const challengeExample = await call('/example', challenge.cookie);

    expect(challengeSnapshot.status).toBe(401);
    expect(challengeExample.status).toBe(401);
    expect(requests).toHaveLength(0);

    for (const query of [
      'window=49h',
      'window=1h&window=6h',
      'feature=unknown',
      'operation=observability.example',
      'feature=auth&operation=observability.example',
      'feature=observability&operation=unregistered',
      'start=1900&limit=999999&service=private',
    ]) {
      const invalid = await call('?' + query, owner.cookie);

      expect(invalid.status).toBe(400);
    }

    const invalidExample = await call('/example?input=synthetic', owner.cookie);
    const example = await call('/example', owner.cookie);

    expect(invalidExample.status).toBe(400);
    expect(example.status).toBe(204);
    expect(requests).toHaveLength(0);

    const response = await call('?window=6h&feature=observability&operation=observability.example', owner.cookie);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body).not.toContain(syntheticTraceMarker);
    expect(JSON.parse(body)).toMatchObject({
      state: 'ready',
      limited: false,
      backend: {
        groups: [
          { name: 'observability.example', feature: 'observability', count: 2, failureRate: 0.5, p50: 20, p95: 100 },
        ],
        operations: ['observability.example'],
        failures: [{ name: 'observability.example', category: 'rejected', count: 1, traceId: syntheticFailureTraceId }],
      },
      usage: { groups: [{ name: 'telemetry_example', feature: 'observability', count: 2, p95: 121 }] },
      browserErrors: [
        { application: 'web-app', code: 'request_failed', kind: 'TypeError', screen: 'admin_observability' },
        { application: 'web-app', code: 'request_failed', kind: 'TypeError', screen: 'admin_observability' },
      ],
    });
    expect(
      requests.map(({ url }) => ({
        service: url.searchParams.get('query.serviceName'),
        operation: url.searchParams.get('query.operationName'),
      })),
    ).toEqual(traceSearches);
    for (const { url, headers } of requests) {
      expect(headers.get('authorization')).toBe('Basic ' + Buffer.from('synthetic:query').toString('base64'));
      expect(headers.has('cookie')).toBe(false);
      expect(url.pathname).toBe('/api/v3/traces');
      const params = url.searchParams;

      expect(params.get('query.searchDepth')).toBe('100');
      expect(params.get('query.rawTraces')).toBe('true');
      expect(Date.parse(params.get('query.startTimeMax')!) - Date.parse(params.get('query.startTimeMin')!)).toBe(
        21_600_000,
      );
    }

    const worker = await call('?feature=social_images&operation=social_images.page.generate', owner.cookie);

    const workerData = await worker.json();

    expect(workerData).toMatchObject({
      backend: { groups: [{ name: 'social_images.page.generate', feature: 'social_images', count: 2 }] },
    });

    mode = 'empty';
    const empty = await call('', owner.cookie);

    const emptyData = await empty.json();

    expect(emptyData).toEqual({
      state: 'ready',
      limited: false,
      backend: { groups: [], failures: [], series: [], operations: [] },
      usage: { groups: [], failures: [] },
      browserErrors: [],
    });
    for (const failureMode of ['partial', 'oversize', 'failed'] as const) {
      mode = failureMode;
      const failure = await call('', owner.cookie);

      expect(failure.status).toBe(502);
      expect(failure.headers.get('cache-control')).toBe('private, no-store');
      const failureData = await failure.json();

      expect(failureData).toEqual({ state: 'query_error' });
    }

    requests.length = 0;

    await owner.call('POST', '/logout', {});

    const revoked = await call('', owner.cookie);

    expect(revoked.status).toBe(401);
    expect(requests).toHaveLength(0);
  });
});
