import { browserActivityFeature, isBrowserActivity } from './activity';
import { applications, browserErrorCodes, browserErrorKinds, screens, type BrowserErrorReport } from './contract';
import type { TelemetryFeature } from './features';

export const traceSearches = [
  { service: 'web-gateway', operation: 'http.request' },
  { service: 'web-gateway', operation: 'realtime.operation' },
  { service: 'web-gateway', operation: 'frontend.flow' },
  { service: 'web-gateway', operation: 'frontend.usage' },
  { service: 'web-gateway', operation: 'frontend.error' },
  { service: 'worker', operation: 'job.execute' },
] as const;

export type TraceSearch = (typeof traceSearches)[number];
export type BackendSpan = 'http.request' | 'realtime.operation' | 'job.execute';
type OperationCatalog = {
  featureForOperation: (value: unknown, name: BackendSpan) => TelemetryFeature | undefined;
  isPublicPageOperation: (operation: string) => boolean;
};

export const telemetryWindows = ['1h', '6h', '24h', '48h'] as const;
export const telemetryWindowHours = { '1h': 1, '6h': 6, '24h': 24, '48h': 48 } as const;
export type TelemetryWindow = (typeof telemetryWindows)[number];
export type TelemetrySelection = { window: TelemetryWindow; feature?: TelemetryFeature; operation?: string };

const bucketCount = 12;

const httpOutcomes = ['success', 'rejected', 'cancelled', 'error'] as const;

export const telemetryFailureCategories = [
  'cancelled',
  'unavailable',
  'internal',
  'invalid_request',
  'unauthenticated',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  'rejected',
  'error',
] as const;
const traceIdPattern = /^(?!0+$)[a-f0-9]{32}$/;
const spanIdPattern = /^(?!0+$)[a-f0-9]{16}$/;
const timestampPattern = /^\d{1,20}$/;

export type TelemetryKind = 'operation' | 'flow' | 'event';
export type TelemetryFailure = {
  key: string;
  name: string;
  feature: TelemetryFeature;
  category: (typeof telemetryFailureCategories)[number];
  count: number;
  traceId: string;
  at: number;
};
type TelemetryMetrics = {
  count: number;
  failed: number;
  cancelled: number;
  notFound: number;
  failureRate: number;
  p50: number | null;
  p95: number | null;
};
export type TelemetryGroup = TelemetryMetrics & {
  key: string;
  kind: TelemetryKind;
  name: string;
  feature: TelemetryFeature;
};
export type TelemetrySeries = {
  feature: TelemetryFeature;
  buckets: (TelemetryMetrics & { at: number })[];
};
type TelemetrySection = { groups: TelemetryGroup[]; failures: TelemetryFailure[] };
type TelemetrySummary = {
  backend: TelemetrySection & { series: TelemetrySeries[]; operations: string[] };
  usage: TelemetrySection;
  browserErrors: BrowserErrorRow[];
};
export type BrowserErrorRow = Omit<BrowserErrorReport, 'correlation'> & {
  at: number;
  traceId: string;
  release?: string;
};
export const browserErrorLimit = 50;

export type ObservabilitySnapshot =
  | { state: 'disabled' }
  | { state: 'query_error' }
  | ({ state: 'ready' } & TelemetrySummary &
      ({ limited: false } | { limited: true; coveredRange: { start: number; end: number } | null }));

type Event = Pick<TelemetryGroup, 'feature' | 'kind' | 'name'> & {
  outcome: (typeof httpOutcomes)[number] | 'not_found';
  category?: TelemetryFailure['category'];
  durationMs?: number;
};
type Counts = Pick<TelemetryMetrics, 'count' | 'failed' | 'cancelled' | 'notFound'> & { durations: number[] };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function attribute(attributes: unknown, name: string): string | number | undefined {
  const value = record(record(items(attributes).find((item) => record(item)['key'] === name))['value']);
  const { stringValue, doubleValue, intValue } = value;

  if (typeof stringValue === 'string') {
    return stringValue;
  }

  if (typeof doubleValue === 'number') {
    return doubleValue;
  }

  return typeof intValue === 'string' && /^\d{1,16}$/.test(intValue) ? Number(intValue) : undefined;
}

/** Jaeger v3 emits OTLP envelopes. Only the resource and operation used in the search contribute spans. */
export function* matchingSpans(envelopes: readonly unknown[], { service, operation }: TraceSearch) {
  for (const envelope of envelopes) {
    for (const item of items(record(record(envelope)['result'])['resourceSpans'])) {
      const resource = record(item);

      if (attribute(record(resource['resource'])['attributes'], 'service.name') !== service) {
        continue;
      }

      for (const scope of items(resource['scopeSpans'])) {
        for (const value of items(record(scope)['spans'])) {
          const span = record(value);

          if (span['name'] === operation && matches(span['traceId'], traceIdPattern)) {
            yield span;
          }
        }
      }
    }
  }
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function spanIdentity(span: Record<string, unknown>) {
  const { traceId, spanId, startTimeUnixNano: startTime } = span;

  if (matches(traceId, traceIdPattern) && matches(spanId, spanIdPattern) && matches(startTime, timestampPattern)) {
    return { traceId, id: `${traceId}/${spanId}`, startTime, at: Number(BigInt(startTime) / BigInt(1000)) };
  }

  return undefined;
}

/** Returns the first covered millisecond, or the end when a capped search has no usable interval. */
export function limitedSearchStart(
  spans: readonly Record<string, unknown>[],
  attributes: Readonly<Record<string, string>>,
  start: number,
  end: number,
  depth: number,
): number | undefined {
  const traceIds = new Set(spans.map((span) => span['traceId']));

  if (traceIds.size < depth) {
    return undefined;
  }

  const filters = Object.entries(attributes);
  const latestByTrace = new Map<string, number>();

  for (const span of spans) {
    const identity = spanIdentity(span);

    if (
      identity &&
      identity.at >= start * 1_000 &&
      identity.at <= end * 1_000 &&
      filters.every(([key, value]) => attribute(span['attributes'], key) === value)
    ) {
      const { traceId, at } = identity;

      latestByTrace.set(traceId, Math.max(at, latestByTrace.get(traceId) ?? at));
    }
  }

  if (latestByTrace.size !== traceIds.size) {
    return end;
  }

  // Badger ranks traces by their latest matching span. Skip the cutoff millisecond, where omitted traces can tie.
  return Math.floor(Math.min(...latestByTrace.values()) / 1_000) + 1;
}

function emptyCounts(): Counts {
  return { count: 0, failed: 0, cancelled: 0, notFound: 0, durations: [] };
}

function tally(counts: Counts, { outcome, durationMs }: Event): void {
  counts.count++;

  if (durationMs !== undefined) {
    counts.durations.push(durationMs);
  }

  if (outcome === 'not_found') {
    counts.notFound++;
  } else if (outcome === 'cancelled') {
    counts.cancelled++;
  } else if (outcome === 'rejected' || outcome === 'error') {
    counts.failed++;
  }
}

function metrics({ durations, ...counts }: Counts): TelemetryMetrics {
  durations.sort((a, b) => a - b);
  const rateCount = counts.count - counts.notFound;

  return {
    ...counts,
    failureRate: rateCount ? counts.failed / rateCount : 0,
    p50: durations[Math.ceil(durations.length * 0.5) - 1] ?? null,
    p95: durations[Math.ceil(durations.length * 0.95) - 1] ?? null,
  };
}

function collectSection() {
  const groups = new Map<string, Pick<Event, 'feature' | 'kind' | 'name'> & { counts: Counts }>();
  const failures = new Map<string, TelemetryFailure>();

  return {
    add(event: Event, { traceId, at }: { traceId: string; at: number }): void {
      const { feature, kind, name, outcome } = event;
      const key = `${kind} ${name}`;
      const group = groups.get(key) ?? { feature, kind, name, counts: emptyCounts() };

      tally(group.counts, event);
      groups.set(key, group);

      if (outcome === 'error' || outcome === 'rejected') {
        const category = event.category ?? outcome;
        const failureKey = `${key} ${category}`;
        const previous = failures.get(failureKey);
        const example =
          !previous || at > previous.at || (at === previous.at && traceId < previous.traceId)
            ? { at, traceId }
            : previous;

        failures.set(failureKey, {
          key: failureKey,
          feature,
          name,
          category,
          count: (previous?.count ?? 0) + 1,
          at: example.at,
          traceId: example.traceId,
        });
      }
    },
    summary(): TelemetrySection {
      return {
        groups: [...groups.entries()]
          .sort(([a, first], [b, second]) => first.feature.localeCompare(second.feature) || a.localeCompare(b))
          .map(([key, { counts, ...group }]) => ({ key, ...group, ...metrics(counts) })),
        failures: [...failures.values()].sort((a, b) => b.at - a.at || a.key.localeCompare(b.key)),
      };
    },
  };
}

export function aggregateTraces(
  spans: Iterable<Record<string, unknown>>,
  catalog: OperationCatalog,
  { start, end, feature, operation }: { start: number; end: number; feature?: TelemetryFeature; operation?: string },
): TelemetrySummary {
  const backend = collectSection();
  const usage = collectSection();
  const browserErrors: BrowserErrorRow[] = [];
  const operations = new Set<string>();
  const series = new Map<TelemetryFeature, Counts[]>();
  const seen = new Set<string>();
  const duration = end - start;

  for (const span of duration > 0 ? spans : []) {
    const identity = spanIdentity(span);

    if (!identity || identity.at < start || identity.at > end || seen.has(identity.id)) {
      continue;
    }

    if (span['name'] === 'frontend.error') {
      const report = browserError(span['attributes'], identity);

      if (report) {
        seen.add(identity.id);
        browserErrors.push(report);
      }

      continue;
    }

    const event = classify(span, identity.startTime, catalog);

    if (!event || (feature && event.feature !== feature)) {
      continue;
    }

    seen.add(identity.id);

    if (event.kind !== 'operation') {
      usage.add(event, identity);
      continue;
    }

    operations.add(event.name);

    if (!operation || event.name === operation) {
      backend.add(event, identity);

      const buckets = series.get(event.feature) ?? Array.from({ length: bucketCount }, emptyCounts);
      const index = Math.min(bucketCount - 1, Math.floor(((identity.at - start) * bucketCount) / duration));

      tally(buckets[index], event);
      series.set(event.feature, buckets);
    }
  }

  return {
    backend: {
      ...backend.summary(),
      operations: [...operations].sort(),
      series: [...series.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, buckets]) => ({
          feature: name,
          buckets: buckets.map((counts, index) => ({
            at: start + Math.ceil((index * duration) / bucketCount),
            ...metrics(counts),
          })),
        })),
    },
    usage: usage.summary(),
    browserErrors: browserErrors
      .sort((a, b) => b.at - a.at || a.traceId.localeCompare(b.traceId))
      .slice(0, browserErrorLimit),
  };
}

function httpDuration(startTime: string, endTime: unknown): number | undefined {
  if (!matches(endTime, timestampPattern)) {
    return undefined;
  }

  const nanos = BigInt(endTime) - BigInt(startTime);

  return nanos >= 0 ? Number(nanos) / 1_000_000 : undefined;
}

function classify(span: Record<string, unknown>, startTime: string, catalog: OperationCatalog): Event | undefined {
  const name = span['name'];

  if (name === 'http.request' || name === 'realtime.operation' || name === 'job.execute') {
    return classifyBackend(name, span, startTime, catalog);
  }

  return classifyBrowser(span);
}

function classifyBackend(
  name: BackendSpan,
  { attributes, endTimeUnixNano: endTime }: Record<string, unknown>,
  startTime: string,
  { featureForOperation, isPublicPageOperation }: OperationCatalog,
): Event | undefined {
  const outcome = attribute(attributes, 'outcome');
  const operation = attribute(attributes, 'operation');
  const feature = featureForOperation(operation, name);
  const recordedFeature = attribute(attributes, 'feature');
  const durationMs = httpDuration(startTime, endTime);

  // Derive the feature from the reviewed operation for both new and pre-upgrade traces.
  if (
    typeof operation === 'string' &&
    feature &&
    (recordedFeature === undefined || recordedFeature === feature) &&
    includesValue(httpOutcomes, outcome) &&
    durationMs !== undefined
  ) {
    const status = attribute(attributes, 'http.response.status_code') ?? attribute(attributes, 'http.status_code');
    const category = attribute(attributes, 'error.category');
    const notFound =
      name === 'http.request' &&
      isPublicPageOperation(operation) &&
      (status === 404 || (status === undefined && outcome === 'rejected' && category === 'not_found'));

    return {
      kind: 'operation',
      feature,
      name: operation,
      outcome: notFound ? 'not_found' : outcome,
      category: includesValue(telemetryFailureCategories, category) ? category : undefined,
      durationMs,
    };
  }

  return undefined;
}

function classifyBrowser(span: Record<string, unknown>): Event | undefined {
  const { name, attributes } = span;

  const activity =
    name === 'frontend.usage'
      ? { kind: 'usage', event: attribute(attributes, 'event') }
      : {
          kind: 'flow',
          flow: attribute(attributes, 'flow'),
          outcome: attribute(attributes, 'outcome'),
          durationMs: attribute(attributes, 'duration_ms'),
        };

  if (!isBrowserActivity(activity)) {
    return undefined;
  }

  const feature = browserActivityFeature(activity);
  const recordedFeature = attribute(attributes, 'feature');

  if (recordedFeature !== undefined && recordedFeature !== feature) {
    return undefined;
  }

  return activity.kind === 'usage'
    ? { kind: 'event', feature, name: activity.event, outcome: 'success' }
    : { kind: 'flow', feature, name: activity.flow, outcome: activity.outcome, durationMs: activity.durationMs };
}

function browserError(
  attributes: unknown,
  { traceId, at }: { traceId: string; at: number },
): BrowserErrorRow | undefined {
  const application = attribute(attributes, 'frontend.application');
  const code = attribute(attributes, 'frontend.error.code');
  const kind = attribute(attributes, 'frontend.error.kind');
  const recordedScreen = attribute(attributes, 'frontend.screen');
  // Normalize the former screen category while previously exported reports are retained.
  const screen = recordedScreen === 'admin_metrics' ? 'admin_observability' : recordedScreen;

  if (
    !includesValue(applications, application) ||
    !includesValue(browserErrorCodes, code) ||
    !includesValue(browserErrorKinds, kind) ||
    !includesValue(screens, screen)
  ) {
    return undefined;
  }

  const release = attribute(attributes, 'frontend.release');
  const asset = attribute(attributes, 'code.asset');
  const line = attribute(attributes, 'code.line');
  const column = attribute(attributes, 'code.column');
  const fingerprint = /^[a-f0-9]{64}$/;
  const position = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1_000_000;

  return {
    application,
    code,
    kind,
    screen,
    traceId,
    at,
    ...(matches(release, fingerprint) && matches(asset, fingerprint) && position(line) && position(column)
      ? { release, location: { asset, line, column } }
      : {}),
  };
}

function includesValue<T>(values: readonly T[], value: unknown): value is T {
  return values.some((item) => item === value);
}
