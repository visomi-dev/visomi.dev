import { describe, expect, it } from 'vitest';

import { aggregateTraces, limitedSearchStart, matchingSpans, traceSearches } from './jaeger-traces';

const traceId = 'a'.repeat(32);
const privateMarker = 'SYNTHETIC_PRIVATE_ATTRIBUTE';
const operation = 'observability.example';
const operationFeatures = new Map([
  [operation, 'observability'],
  ['api.unmatched', 'api'],
  ['auth.session.read', 'auth'],
  ['site.home', 'site'],
  ['social_images.page.generate', 'social_images'],
] as const);
const featureForOperation = (value: unknown) =>
  typeof value === 'string' ? [...operationFeatures].find(([name]) => name === value)?.[1] : undefined;
const catalog = { featureForOperation, isPublicPageOperation: (name: string) => name === 'site.home' };
const attribute = (key: string, value: string | number) => ({
  key,
  value: typeof value === 'number' ? { intValue: String(value) } : { stringValue: value },
});
const span = (id: number, name: string, milliseconds: number, attributes: ReturnType<typeof attribute>[]) => ({
  name,
  traceId,
  spanId: id.toString(16).padStart(16, '0'),
  startTimeUnixNano: String(id * 1_000_000),
  endTimeUnixNano: String((id + milliseconds) * 1_000_000),
  attributes: [...attributes, attribute('url.full', privateMarker)],
});
const envelope = (spans: unknown[], service = 'web-gateway') => ({
  result: {
    resourceSpans: [{ resource: { attributes: [attribute('service.name', service)] }, scopeSpans: [{ spans }] }],
  },
});

const checked = (...fixtures: unknown[]) => traceSearches.flatMap((search) => [...matchingSpans(fixtures, search)]);

describe('Jaeger v3 trace aggregation', () => {
  it('uses nearest rank, excludes cancellations from failed counts, and deduplicates spans', () => {
    const durations = Array.from({ length: 20 }, (_, index) => index + 1);
    const outcomes = new Map([
      [20, 'error'],
      [19, 'rejected'],
      [18, 'cancelled'],
    ]);
    const fixture = envelope(
      durations.map((duration) =>
        span(duration, 'http.request', duration, [
          attribute('operation', operation),
          attribute('outcome', outcomes.get(duration) ?? 'success'),
        ]),
      ),
    );

    const { backend } = aggregateTraces(checked(fixture, fixture), catalog, { start: 0, end: 24_000 });

    expect(backend).toMatchObject({
      groups: [
        {
          key: 'operation observability.example',
          kind: 'operation',
          name: operation,
          count: 20,
          failed: 2,
          cancelled: 1,
          failureRate: 0.1,
          p50: 10,
          p95: 19,
        },
      ],
      failures: [
        { name: operation, feature: 'observability', category: 'error', count: 1, traceId, at: 20_000 },
        { name: operation, feature: 'observability', category: 'rejected', count: 1, traceId, at: 19_000 },
      ],
    });
  });

  it('excludes page misses from both sides of the rate while retaining volume and latency', () => {
    const request = (id: number, operation: string, outcome: string, ...attributes: ReturnType<typeof attribute>[]) =>
      span(id, 'http.request', id, [attribute('operation', operation), attribute('outcome', outcome), ...attributes]);
    const fixture = envelope([
      request(2, 'site.home', 'rejected', attribute('http.response.status_code', 404)),
      request(
        3,
        'site.home',
        'error',
        attribute('http.response.status_code', 500),
        attribute('error.category', 'not_found'),
      ),
      request(4, 'site.home', 'success', attribute('http.response.status_code', 200)),
      request(6, 'site.home', 'rejected', attribute('error.category', 'not_found')),
      request(7, 'site.home', 'rejected', attribute('http.status_code', 404)),
      request(8, 'api.unmatched', 'rejected', attribute('http.response.status_code', 404)),
      request(9, 'site.home', 'rejected', attribute('http.response.status_code', 403)),
    ]);

    const { backend } = aggregateTraces(checked(fixture), catalog, { start: 0, end: 24_000 });

    expect(backend.groups).toMatchObject([
      { name: 'api.unmatched', count: 1, failed: 1, notFound: 0, failureRate: 1 },
      { name: 'site.home', count: 6, failed: 2, notFound: 3, failureRate: 2 / 3, p50: 4, p95: 9 },
    ]);
    expect(backend.series[1].buckets[1]).toMatchObject({ count: 2, failed: 1, notFound: 1, failureRate: 1, p50: 2 });
    expect(backend.series[1].buckets[3]).toMatchObject({ count: 2, failed: 0, notFound: 2, failureRate: 0, p95: 7 });
    expect(backend.failures).toMatchObject([
      { name: 'site.home', feature: 'site', category: 'rejected', traceId, at: 9_000, count: 1 },
      { name: 'api.unmatched', feature: 'api', category: 'rejected', traceId, at: 8_000, count: 1 },
      { name: 'site.home', feature: 'site', category: 'not_found', traceId, at: 3_000, count: 1 },
    ]);
  });

  it('groups by operation and reviewed category, with a deterministic latest example', () => {
    const request = (id: number, category: string, name = operation) =>
      span(id, 'http.request', 1, [
        attribute('operation', name),
        attribute('outcome', 'rejected'),
        attribute('error.category', category),
      ]);
    const latest = request(5, 'rate_limited');
    const lowerTraceId = '1'.repeat(32);
    const bestExample = { ...latest, traceId: lowerTraceId };
    const fixture = envelope([
      request(6, 'invalid_request'),
      request(4, 'rate_limited', 'auth.session.read'),
      request(2, 'rate_limited'),
      request(3, privateMarker),
      latest,
      bestExample,
      bestExample,
    ]);

    const { backend } = aggregateTraces(checked(fixture), catalog, { start: 0, end: 10_000 });

    expect(backend.failures).toMatchObject([
      { name: operation, category: 'invalid_request', count: 1, at: 6_000 },
      {
        key: 'operation observability.example rate_limited',
        name: operation,
        category: 'rate_limited',
        count: 3,
        at: 5_000,
        traceId: lowerTraceId,
      },
      { name: 'auth.session.read', category: 'rate_limited', count: 1, at: 4_000 },
      { name: operation, category: 'rejected', count: 1, at: 3_000 },
    ]);
    expect(JSON.stringify(backend)).not.toContain(privateMarker);
  });

  it('finds the capped cutoff from the latest matching span per trace', () => {
    const matching = (id: number, name = operation) =>
      span(id, 'http.request', 1, [attribute('operation', name), attribute('feature', 'observability')]);
    const newerTrace = { ...matching(8), traceId: 'b'.repeat(32) };
    const olderTrace = [matching(1), matching(4), matching(9, 'auth.session.read'), matching(11)];
    const filters = { operation, feature: 'observability' };

    expect(limitedSearchStart(olderTrace, filters, 1, 10, 2)).toBeUndefined();
    expect(limitedSearchStart([...olderTrace, newerTrace], filters, 1, 10, 2)).toBe(5);
    expect(limitedSearchStart([matching(9, 'auth.session.read'), newerTrace], filters, 1, 10, 2)).toBe(10);
  });

  it('keeps bucket starts inside a short range and assigns boundary events to the next bucket', () => {
    const request = span(2, 'http.request', 1, [attribute('operation', operation), attribute('outcome', 'success')]);
    const at = (micros: number, spanId: string) => ({
      ...request,
      spanId: spanId.repeat(16),
      startTimeUnixNano: String(micros * 1_000),
    });

    const { backend } = aggregateTraces([at(1_083, '1'), at(1_084, '2'), at(2_001, '3'), at(2_002, '4')], catalog, {
      start: 1_000,
      end: 2_001,
    });
    const [{ buckets }] = backend.series;

    expect(buckets[0]).toMatchObject({ at: 1_000, count: 1 });
    expect(buckets[1]).toMatchObject({ at: 1_084, count: 1 });
    expect(buckets.at(-1)).toMatchObject({ at: 1_918, count: 1 });
  });

  it('uses the reported browser duration, and drops private or malformed names, IDs and times', () => {
    const flow = span(2, 'frontend.flow', 1, [
      attribute('flow', 'telemetry_example'),
      attribute('outcome', 'success'),
      attribute('duration_ms', 321),
    ]);
    const result = aggregateTraces(
      checked(
        envelope([flow], 'web-api'),
        envelope([
          flow,
          null,
          { ...flow, traceId: '0'.repeat(32) },
          { ...flow, traceId: privateMarker },
          { ...flow, spanId: privateMarker },
          { ...flow, startTimeUnixNano: privateMarker },
          { ...flow, startTimeUnixNano: '1' },
          span(3, 'http.request', 1, [attribute('operation', privateMarker), attribute('outcome', 'error')]),
          span(4, 'frontend.flow', 1, [
            attribute('flow', privateMarker),
            attribute('outcome', 'error'),
            attribute('duration_ms', 5),
          ]),
          span(6, 'frontend.usage', 1, [attribute('event', 'auth_opened')]),
        ]),
      ),
      catalog,
      { start: 1_000, end: 6_000 },
    );

    expect(result.usage.groups).toMatchObject([
      { key: 'event auth_opened', count: 1, failureRate: 0, p50: null, p95: null },
      { key: 'flow telemetry_example', count: 1, failureRate: 0, p50: 321, p95: 321 },
    ]);
    expect(result.usage.failures).toEqual([]);
    expect(JSON.stringify(result)).not.toContain(privateMarker);
  });
  it('uses fixed bucket boundaries and isolates the filtered operation from browser usage', () => {
    const http = (
      id: number,
      duration: number,
      name: string = operation,
      outcome = 'success',
      feature = 'observability',
    ) =>
      span(id, 'http.request', duration, [
        attribute('operation', name),
        attribute('outcome', outcome),
        attribute('feature', feature),
      ]);
    const fixture = envelope([
      http(1, 5),
      http(2, 10),
      http(3, 20, operation, 'error'),
      http(5, 30, 'auth.session.read', 'success', 'auth'),
      http(6, 40, operation, 'success', privateMarker),
      http(25, 90, operation, 'cancelled'),
      http(26, 100),
      span(7, 'frontend.usage', 1, [attribute('event', 'observability_opened')]),
      span(8, 'frontend.usage', 1, [attribute('event', privateMarker)]),
    ]);
    const selected = aggregateTraces(checked(fixture), catalog, {
      start: 1_000,
      end: 25_000,
      feature: 'observability',
      operation,
    });
    const series = selected.backend.series[0];

    expect(series.feature).toBe('observability');
    expect(series.buckets).toHaveLength(12);
    expect(series.buckets[0]).toMatchObject({ at: 1_000, count: 2, failed: 0, p50: 5, p95: 10 });
    expect(series.buckets[1]).toMatchObject({ at: 3_000, count: 1, failed: 1, failureRate: 1, p50: 20, p95: 20 });
    expect(series.buckets[2]).toMatchObject({ at: 5_000, count: 0, p50: null, p95: null });
    expect(series.buckets[11]).toMatchObject({ at: 23_000, count: 1, cancelled: 1, failed: 0, p95: 90 });
    expect(selected.backend.operations).toEqual([operation]);
    expect(selected.usage.groups).toMatchObject([{ kind: 'event', name: 'observability_opened', count: 1 }]);
    expect(JSON.stringify(selected)).not.toContain(privateMarker);

    const grouped = aggregateTraces(checked(fixture), catalog, { start: 1_000, end: 25_000 });

    expect(grouped.backend.series.map(({ feature }) => feature)).toEqual(['auth', 'observability']);
  });
  it('matches the searched service and span name before projecting worker and browser errors', () => {
    const asset = 'a'.repeat(64);
    const release = 'b'.repeat(64);
    const attributes = [
      attribute('frontend.application', 'web-app'),
      attribute('frontend.error.code', 'request_failed'),
      attribute('frontend.error.kind', 'TypeError'),
      attribute('frontend.screen', 'admin_metrics'),
      attribute('frontend.release', release),
      attribute('code.asset', asset),
      attribute('code.line', 12),
      attribute('code.column', 50),
    ];
    const error = span(5, 'frontend.error', 1, attributes);
    const job = span(6, 'job.execute', 10, [
      attribute('operation', 'social_images.page.generate'),
      attribute('outcome', 'success'),
    ]);
    const gateway = envelope([
      job,
      error,
      span(7, 'frontend.error', 1, [...attributes.slice(0, -1), attribute('code.column', 1_000_001)]),
      span(8, 'frontend.error', 1, [attribute('frontend.application', privateMarker), ...attributes]),
    ]);
    const worker = envelope([job, span(9, 'frontend.error', 1, attributes)], 'worker');
    const spans = [
      ...matchingSpans([gateway, worker], { service: 'web-gateway', operation: 'frontend.error' }),
      ...matchingSpans([gateway, worker], { service: 'worker', operation: 'job.execute' }),
    ];
    const result = aggregateTraces(spans, catalog, { start: 0, end: 24_000 });

    expect(result.backend.groups).toMatchObject([{ name: 'social_images.page.generate', count: 1, p95: 10 }]);
    expect(result.browserErrors).toEqual([
      {
        at: 7_000,
        traceId,
        application: 'web-app',
        screen: 'admin_observability',
        code: 'request_failed',
        kind: 'TypeError',
      },
      {
        at: 5_000,
        traceId,
        application: 'web-app',
        screen: 'admin_observability',
        code: 'request_failed',
        kind: 'TypeError',
        release,
        location: { asset, line: 12, column: 50 },
      },
    ]);
  });
  it('orders and caps recent browser errors after deduplication', () => {
    const attributes = [
      attribute('frontend.application', 'web-site'),
      attribute('frontend.error.code', 'unhandled_exception'),
      attribute('frontend.error.kind', 'Error'),
      attribute('frontend.screen', 'home'),
    ];
    const event = (id: number) => span(id, 'frontend.error', 1, attributes);
    const fixture = envelope([...Array.from({ length: 51 }, (_, index) => event(index + 1)), event(51)]);
    const result = aggregateTraces(checked(fixture), catalog, { start: 0, end: 52_000 });

    expect(result.browserErrors).toHaveLength(50);
    expect(result.browserErrors[0]?.at).toBe(51_000);
    expect(result.browserErrors.at(-1)?.at).toBe(2_000);
  });
});
