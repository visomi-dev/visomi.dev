import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TelemetrySelection } from '@visomi-stack/web-shared-observability/lib/jaeger-traces';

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

  it('marks the search limit and returns at most 20 recent failures', async () => {
    const trace = syntheticJaegerTrace('http.request');
    const [resource] = trace.result.resourceSpans;
    const [scope] = resource.scopeSpans;
    const [, failed] = scope.spans;

    scope.spans = Array.from({ length: 100 }, (_, index) => ({
      ...failed,
      traceId: (index + 1).toString(16).padStart(32, '0'),
    }));

    const fetch = vi.fn((endpoint: URL) => {
      const body = endpoint.searchParams.get('query.operationName') === 'http.request' ? trace : { result: {} };

      return new Response(JSON.stringify(body));
    });

    vi.stubGlobal('fetch', fetch);

    const result = await createObservabilityQuery(configured)({ window: '24h' });

    expect(result).toMatchObject({
      state: 'ready',
      limited: true,
      backend: { groups: [{ count: 100, failureRate: 1 }] },
    });

    if (result.state === 'ready') {
      expect(result.backend.failures).toHaveLength(20);
    }
  });

  it('keeps a contact 500 and an API 404 visible after a newer burst of page 404s', async () => {
    const start = Date.now() - 1_000;
    const trace = syntheticJaegerTrace('http.request', start);
    const [scope] = trace.result.resourceSpans[0].scopeSpans;
    const [request] = scope.spans;
    const response = (index: number, operation: string, status: number, outcome: string) => ({
      ...request,
      traceId: (index + 1).toString(16).padStart(32, '0'),
      startTimeUnixNano: `${start + index}000000`,
      endTimeUnixNano: `${start + index + 20}000000`,
      attributes: [
        { key: 'operation', value: { stringValue: operation } },
        { key: 'outcome', value: { stringValue: outcome } },
        { key: 'http.response.status_code', value: { intValue: String(status) } },
      ],
    });
    const contact = response(0, 'contact.submit', 500, 'error');
    const api = response(1, 'api.unmatched', 404, 'rejected');
    const pageError = response(2, 'blog.article', 503, 'error');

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
          { key: 'operation blog.article', outcome: 'error', traceId: pageError.traceId },
          { key: 'operation api.unmatched', outcome: 'rejected', traceId: api.traceId },
          { key: 'operation contact.submit', outcome: 'error', traceId: contact.traceId },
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
