import type { BrowserApplication } from './contract';
import type { TelemetryFeature } from './features';

const usageFeatures = {
  app_opened: 'app',
  auth_opened: 'auth',
  observability_opened: 'observability',
  site_opened: 'site',
  blog_opened: 'blog',
} as const satisfies Record<string, TelemetryFeature>;

const usageEvents = new Set(Object.keys(usageFeatures));
const outcomes = ['success', 'cancelled', 'error'] as const;

export type BrowserUsageEvent = keyof typeof usageFeatures;
export type BrowserActivityOutcome = (typeof outcomes)[number];
const flowFeatures = { signin_password: 'auth', telemetry_example: 'observability' } as const;
const flows = new Set(Object.keys(flowFeatures));

export type BrowserFlow = keyof typeof flowFeatures;
export type BrowserActivity =
  | { kind: 'usage'; event: BrowserUsageEvent }
  | { kind: 'flow'; flow: BrowserFlow; outcome: BrowserActivityOutcome; durationMs: number };

export const maximumActivityDurationMs = 3_600_000;

export function browserUsageFeature(event: BrowserUsageEvent): TelemetryFeature {
  return usageFeatures[event];
}

export function browserActivityFeature(activity: BrowserActivity): TelemetryFeature {
  return activity.kind === 'usage' ? browserUsageFeature(activity.event) : flowFeatures[activity.flow];
}

export function browserActivityApplication(activity: BrowserActivity): BrowserApplication {
  return activity.kind === 'usage' && (activity.event === 'site_opened' || activity.event === 'blog_opened')
    ? 'web-site'
    : 'web-app';
}

export function isBrowserActivity(value: unknown): value is BrowserActivity {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const input = value as Record<string, unknown>;
  const { kind, event, flow, durationMs, outcome } = input;
  const keys = Object.keys(input);

  if (kind === 'usage') {
    return (
      keys.length === 2 &&
      keys.includes('kind') &&
      keys.includes('event') &&
      typeof event === 'string' &&
      usageEvents.has(event)
    );
  }

  return (
    kind === 'flow' &&
    typeof flow === 'string' &&
    flows.has(flow) &&
    keys.length === 4 &&
    ['kind', 'flow', 'durationMs', 'outcome'].every((key) => keys.includes(key)) &&
    outcomes.some((allowed) => outcome === allowed) &&
    typeof durationMs === 'number' &&
    Number.isInteger(durationMs) &&
    durationMs >= 0 &&
    durationMs <= maximumActivityDurationMs
  );
}
