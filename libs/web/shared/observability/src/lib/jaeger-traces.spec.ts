import { describe, expect, it } from 'vitest';

import { aggregateTraces, matchingSpans, traceSearches } from './jaeger-traces';

const traceId = 'a'.repeat(32);
const privateMarker = 'SYNTHETIC_PRIVATE_ATTRIBUTE';
const operation = 'observability.example';
const operationFeatures = new Map([
  [operation, 'observability'],
  ['auth.session.read', 'auth'],
  ['social_images.page.generate', 'social_images'],
] as const);
const featureForOperation = (value: unknown) =>
  typeof value === 'string' ? [...operationFeatures].find(([name]) => name === value)?.[1] : undefined;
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

    const { backend } = aggregateTraces(checked(fixture, fixture), featureForOperation, { start: 0, end: 24_000 });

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
        { key: 'operation observability.example', feature: 'observability', outcome: 'error', traceId, at: 20_000 },
        { key: 'operation observability.example', feature: 'observability', outcome: 'rejected', traceId, at: 19_000 },
      ],
    });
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
      featureForOperation,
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
    const selected = aggregateTraces(checked(fixture), featureForOperation, {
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

    const grouped = aggregateTraces(checked(fixture), featureForOperation, { start: 1_000, end: 25_000 });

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
    const result = aggregateTraces(spans, featureForOperation, { start: 0, end: 24_000 });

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
    const result = aggregateTraces(checked(fixture), featureForOperation, { start: 0, end: 52_000 });

    expect(result.browserErrors).toHaveLength(50);
    expect(result.browserErrors[0]?.at).toBe(51_000);
    expect(result.browserErrors.at(-1)?.at).toBe(2_000);
  });
});
