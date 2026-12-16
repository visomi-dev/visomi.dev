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
