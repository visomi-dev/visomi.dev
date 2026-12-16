import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  telemetryFailureCategories,
  type TelemetrySelection,
} from '@visomi-stack/web-shared-observability/lib/jaeger-traces';

import { createObservabilityQuery } from '../src/observability/jaeger';

import { syntheticJaegerTrace } from './support/jaeger';

const url = 'http://127.0.0.1:16686';
const configured = { JAEGER_QUERY_URL: url };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('private Jaeger query', () => {
  it('returns disabled without making a request when the connection is unset', async () => {
    const fetch = vi.fn();

    vi.stubGlobal('fetch', fetch);

    const result = await createObservabilityQuery({})({ window: '24h' });

    expect(result).toEqual({ state: 'disabled' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { JAEGER_QUERY_USERNAME: 'synthetic', JAEGER_QUERY_PASSWORD: 'synthetic' },
    { JAEGER_QUERY_URL: 'invalid' },
    { JAEGER_QUERY_URL: 'https://public.example.test:16686' },
    { JAEGER_QUERY_URL: 'file:///tmp/traces' },
    { JAEGER_QUERY_URL: 'http://synthetic@localhost:16686' },
    { JAEGER_QUERY_URL: 'http://:synthetic@localhost:16686' },
    { JAEGER_QUERY_URL: `${url}?q=synthetic` },
    { JAEGER_QUERY_URL: `${url}#synthetic` },
    { ...configured, JAEGER_QUERY_PASSWORD: 'synthetic' },
    { ...configured, JAEGER_QUERY_USERNAME: 'synthetic' },
    { ...configured, JAEGER_QUERY_USERNAME: 'synthetic:name', JAEGER_QUERY_PASSWORD: 'synthetic' },
  ])('rejects misconfiguration before making a request', async (environment) => {
    const fetch = vi.fn();

    vi.stubGlobal('fetch', fetch);

    const result = await createObservabilityQuery(environment)({ window: '24h' });

    expect(result).toEqual({ state: 'query_error' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each<{
    selection: Omit<TelemetrySelection, 'window'>;
    backend: Record<string, string> | null;
    activity: Record<string, string> | null;
  }>([
    { selection: {}, backend: null, activity: null },
    { selection: { feature: 'contact' }, backend: { feature: 'contact' }, activity: { feature: 'contact' } },
    { selection: { operation: 'contact.submit' }, backend: { operation: 'contact.submit' }, activity: null },
    {
      selection: { feature: 'contact', operation: 'contact.submit' },
      backend: { feature: 'contact', operation: 'contact.submit' },
      activity: { feature: 'contact' },
    },
  ])('builds six fixed searches with attribute filters for $selection', async ({ selection, backend, activity }) => {
    const fetch = vi.fn((_url: URL) => Response.json({ result: {} }));

    vi.stubGlobal('fetch', fetch);

    const result = await createObservabilityQuery(configured)({ window: '1h', ...selection });

    expect(result.state).toBe('ready');
    expect(fetch.mock.calls.map(([url]) => url.searchParams.get('query.searchDepth'))).toEqual(Array(6).fill('100'));
    expect(
      Object.fromEntries(
        fetch.mock.calls.map(([url]) => {
          const params = url.searchParams;
          const attributes = params.get('query.attributes');

          return [
            `${params.get('query.serviceName')}/${params.get('query.operationName')}`,
            attributes === null ? null : JSON.parse(attributes),
          ];
        }),
      ),
    ).toEqual({
      'web-gateway/http.request': backend,
      'web-gateway/realtime.operation': backend,
      'web-gateway/frontend.flow': activity,
      'web-gateway/frontend.usage': activity,
      'web-gateway/frontend.error': null,
      'worker/job.execute': backend,
    });
  });

  it('uses the intersection of capped worker and browser error searches for the whole snapshot', async () => {
    const now = Date.UTC(2026, 11, 16, 20);
    const cutoff = now - 3_000;
    const coveredStart = cutoff + 1;

    vi.spyOn(Date, 'now').mockReturnValue(now);

    const worker = syntheticJaegerTrace('job.execute', now - 20_000);
    const errors = syntheticJaegerTrace('frontend.error', cutoff - 1);
    const request = syntheticJaegerTrace('http.request', cutoff);
    const oldRequest = syntheticJaegerTrace('http.request', now - 60_000);
    const oldUsage = syntheticJaegerTrace('frontend.flow', now - 50_000);
    const fillSearch = (trace: ReturnType<typeof syntheticJaegerTrace>, start: number) => {
      const [scope] = trace.result.resourceSpans[0].scopeSpans;
      const [, sample] = scope.spans;

      scope.spans = Array.from({ length: 100 }, (_, index) => ({
        ...sample,
        traceId: (index + 100).toString(16).padStart(32, '0'),
        startTimeUnixNano: `${start + index}000000`,
        endTimeUnixNano: `${start + index + 10}000000`,
      }));
    };

    fillSearch(worker, now - 19_000);
    fillSearch(errors, cutoff);

    const traces = new Map([
      ['http.request', [oldRequest, request]],
      ['frontend.flow', [oldUsage]],
      ['job.execute', [worker]],
      ['frontend.error', [errors]],
    ]);

    vi.stubGlobal('fetch', (endpoint: URL) => {
      const envelopes = traces.get(endpoint.searchParams.get('query.operationName') ?? '') ?? [{ result: {} }];

      return new Response(envelopes.map((trace) => JSON.stringify(trace)).join('\n'));
    });

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    expect(result).toMatchObject({
      state: 'ready',
      limited: true,
      coveredRange: { start: coveredStart, end: now },
      backend: {
        groups: [
          { name: 'auth.session.read', count: 1 },
          { name: 'observability.example', count: 2, failed: 1 },
        ],
        failures: [{ name: 'observability.example', count: 1, category: 'rejected' }],
      },
      usage: { groups: [], failures: [] },
    });

    if (result.state !== 'ready') {
      throw new Error('Expected a ready snapshot');
    }

    expect(result.browserErrors).toHaveLength(50);
    expect(result.browserErrors.every(({ at }) => at >= coveredStart * 1_000)).toBe(true);

    const buckets = result.backend.series.find(({ feature }) => feature === 'observability')?.buckets;

    expect(buckets).toHaveLength(12);
    expect(buckets?.[0]).toMatchObject({ at: coveredStart * 1_000, count: 2 });
    expect(buckets?.at(-1)?.at).toBeLessThan(now * 1_000);
  });

  it('returns no aggregates when the cutoff ties at the end of the window', async () => {
    const now = Date.UTC(2026, 11, 16, 20);
    const trace = syntheticJaegerTrace('http.request', now - 2);
    const [scope] = trace.result.resourceSpans[0].scopeSpans;
    const [, failed] = scope.spans;

    vi.spyOn(Date, 'now').mockReturnValue(now);

    scope.spans = Array.from({ length: 100 }, (_, index) => ({
      ...failed,
      traceId: (index + 1).toString(16).padStart(32, '0'),
    }));
    vi.stubGlobal('fetch', (endpoint: URL) =>
      Response.json(endpoint.searchParams.get('query.operationName') === 'http.request' ? trace : { result: {} }),
    );

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    expect(result).toEqual({
      state: 'ready',
      limited: true,
      coveredRange: null,
      backend: { groups: [], failures: [], operations: [], series: [] },
      usage: { groups: [], failures: [] },
      browserErrors: [],
    });
  });

  it('caps the newest failure groups after counting all occurrences', async () => {
    const now = Date.UTC(2026, 11, 16, 20);
    const start = now - 60_000;
    const trace = syntheticJaegerTrace('http.request', start);
    const [scope] = trace.result.resourceSpans[0].scopeSpans;
    const [, failed] = scope.spans;
    const names = ['auth.session.read', 'contact.submit', 'observability.example'];

    vi.spyOn(Date, 'now').mockReturnValue(now);

    scope.spans = names.flatMap((name, operationIndex) =>
      telemetryFailureCategories.flatMap((category, categoryIndex) =>
        [1, 2].map((occurrence) => {
          const index = operationIndex * 100 + categoryIndex * 3 + occurrence;

          return {
            ...failed,
            spanId: index.toString(16).padStart(16, '0'),
            startTimeUnixNano: `${start + index}000000`,
            endTimeUnixNano: `${start + index + 20}000000`,
            attributes: [
              { key: 'operation', value: { stringValue: name } },
              { key: 'outcome', value: { stringValue: 'rejected' } },
              { key: 'error.category', value: { stringValue: category } },
            ],
          };
        }),
      ),
    );
    vi.stubGlobal('fetch', (endpoint: URL) =>
      Response.json(endpoint.searchParams.get('query.operationName') === 'http.request' ? trace : { result: {} }),
    );

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    if (result.state !== 'ready') {
      throw new Error('Expected a ready snapshot');
    }

    expect(result.limited).toBe(false);
    expect(result.backend.failures).toHaveLength(20);
    expect(result.backend.failures[0]).toMatchObject({ name: 'observability.example', category: 'error', count: 2 });
    expect(result.backend.failures.every(({ count, name }) => count === 2 && name !== 'auth.session.read')).toBe(true);
  });

  it('keeps a contact 500 and an API 404 visible after a newer burst of page 404s', async () => {
    const start = Date.now() - 1_000;
    const trace = syntheticJaegerTrace('http.request', start);
    const [scope] = trace.result.resourceSpans[0].scopeSpans;
    const [request] = scope.spans;
    const response = (index: number, operation: string, status: number, outcome: string, category = 'not_found') => ({
      ...request,
      traceId: (index + 1).toString(16).padStart(32, '0'),
      startTimeUnixNano: `${start + index}000000`,
      endTimeUnixNano: `${start + index + 20}000000`,
      attributes: [
        { key: 'operation', value: { stringValue: operation } },
        { key: 'outcome', value: { stringValue: outcome } },
        { key: 'http.response.status_code', value: { intValue: String(status) } },
        { key: 'error.category', value: { stringValue: category } },
      ],
    });
    const contact = response(0, 'contact.submit', 500, 'error', 'internal');
    const api = response(1, 'api.unmatched', 404, 'rejected');
    const pageError = response(2, 'blog.article', 503, 'error', 'unavailable');

    scope.spans = [
      contact,
      api,
      pageError,
      ...Array.from({ length: 25 }, (_, index) => response(index + 3, 'site.unmatched', 404, 'rejected')),
      response(28, 'app.unmatched', 404, 'rejected'),
      response(29, 'app.observability.render', 404, 'rejected'),
      response(30, 'auth.owner.render', 404, 'rejected'),
      response(31, 'blog.article', 404, 'rejected'),
    ];
    vi.stubGlobal('fetch', (endpoint: URL) =>
      Response.json(endpoint.searchParams.get('query.operationName') === 'http.request' ? trace : { result: {} }),
    );

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    expect(result).toMatchObject({
      state: 'ready',
      limited: false,
      backend: {
        groups: [
          { name: 'api.unmatched', count: 1, failed: 1, notFound: 0, failureRate: 1 },
          { name: 'app.observability.render', count: 1, failed: 0, notFound: 1, failureRate: 0 },
          { name: 'app.unmatched', count: 1, failed: 0, notFound: 1, failureRate: 0 },
          { name: 'auth.owner.render', count: 1, failed: 0, notFound: 1, failureRate: 0 },
          { name: 'blog.article', count: 2, failed: 1, notFound: 1, failureRate: 1 },
          { name: 'contact.submit', count: 1, failed: 1, notFound: 0, failureRate: 1 },
          { name: 'site.unmatched', count: 25, failed: 0, notFound: 25, failureRate: 0 },
        ],
        failures: [
          { name: 'blog.article', category: 'unavailable', count: 1, traceId: pageError.traceId },
          { name: 'api.unmatched', category: 'not_found', count: 1, traceId: api.traceId },
          { name: 'contact.submit', category: 'internal', count: 1, traceId: contact.traceId },
        ],
      },
    });
  });

  it.each([204, 200, 404])('treats an unrecognized response with status %i as a query error', async (status) => {
    vi.stubGlobal('fetch', () => new Response(status === 204 ? null : '', { status }));

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    expect(result).toEqual({ state: 'query_error' });
  });

  it('ignores an operation reported under the wrong span family', async () => {
    const trace = syntheticJaegerTrace('http.request');

    trace.result.resourceSpans[0].scopeSpans[0].spans[0].attributes = [
      { key: 'operation', value: { stringValue: 'social_images.page.generate' } },
      { key: 'outcome', value: { stringValue: 'success' } },
    ];
    vi.stubGlobal('fetch', (endpoint: URL) =>
      Response.json(endpoint.searchParams.get('query.operationName') === 'http.request' ? trace : { result: {} }),
    );

    const result = await createObservabilityQuery(configured)({ window: '24h', feature: 'social_images' });

    expect(result).toMatchObject({ state: 'ready', backend: { groups: [], operations: [], series: [] } });
  });

  it('passes a shared deadline and rejects redirects for all requests', async () => {
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    const fetch = vi.fn(
      (_url: URL, { signal }: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          signal!.addEventListener('abort', () => reject(signal!.reason), { once: true });
        }),
    );

    vi.stubGlobal('fetch', fetch);

    const pending = createObservabilityQuery(configured)({ window: '24h' });

    expect(timeout).toHaveBeenCalledWith(5_000);
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(fetch).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: 'error' }));

    deadline.abort();
    const result = await pending;

    expect(result).toEqual({ state: 'query_error' });
  });
});
