import type { TelemetryFeature } from '@visomi-stack/web-shared-observability/lib/features';

type FeatureOperation = `${TelemetryFeature}.${string}`;

/** Reviewed names keyed by the exposed OpenAPI operation IDs. */
export const httpOperations = {
  api_home: 'api.home',
  api_openapi: 'api.openapi',
  password_signIn: 'auth.password.signin',
  password_verifySignIn: 'auth.password.verify',
  sessions_getSession: 'auth.session.read',
  sessions_logout: 'auth.session.logout',
  contact_owner: 'auth.owner.check',
  contact_submit: 'contact.submit',
  contact_list: 'contact.list',
  contact_detail: 'contact.detail',
  observability_snapshot: 'observability.snapshot',
  observability_example: 'observability.example',
} as const satisfies Record<string, FeatureOperation>;

const otherHttpOperations = [
  'api.gateway.health',
  'api.health',
  'api.ready',
  'api.unmatched',
  'app.contacts.render',
  'app.contact.render',
  'app.visits.render',
  'app.observability.render',
  'app.asset',
  'app.unmatched',
  'auth.owner.render',
  'blog.index',
  'blog.list',
  'blog.article',
  'blog.feed',
  'blog.sitemap',
  'contact.action.submit',
  'observability.browser.config',
  'observability.browser.errors',
  'observability.browser.performance',
  'observability.browser.activity',
  'observability.visits.config',
  'observability.visits.record',
  'observability.visits.summary',
  'realtime.health',
  'site.home',
  'site.journey',
  'site.projects',
  'site.resume',
  'site.stack',
  'site.privacy',
  'site.contact',
  'site.asset',
  'site.redirect',
  'site.error_page',
  'site.unmatched',
  'social_images.page.enqueue',
  'social_images.website.enqueue',
  'social_images.run.read',
  'social_images.run.promote',
] as const satisfies readonly FeatureOperation[];

const realtimeOperations = [
  'realtime.handshake',
  'realtime.session.subscribe',
  'realtime.session.check',
  'realtime.session.notify',
  'realtime.devices.subscribe',
  'realtime.devices.notify',
] as const satisfies readonly FeatureOperation[];

const jobOperations = [
  'social_images.page.generate',
  'social_images.website.generate',
] as const satisfies readonly FeatureOperation[];

export type HttpOperation = (typeof httpOperations)[keyof typeof httpOperations] | (typeof otherHttpOperations)[number];
export type RealtimeOperation = (typeof realtimeOperations)[number];
export type JobOperation = (typeof jobOperations)[number];

const reviewedHttp = new Set<string>([...Object.values(httpOperations), ...otherHttpOperations]);
const reviewedRealtime = new Set<string>(realtimeOperations);
const reviewedJobs = new Set<string>(jobOperations);

/** Page requests whose HTTP 404s are counted separately from failures. */
const publicPageOperations: ReadonlySet<string> = new Set<HttpOperation>([
  'app.contact.render',
  'app.contacts.render',
  'app.observability.render',
  'app.visits.render',
  'app.unmatched',
  'auth.owner.render',
  'blog.article',
  'blog.feed',
  'blog.index',
  'blog.list',
  'blog.sitemap',
  'site.contact',
  'site.error_page',
  'site.home',
  'site.journey',
  'site.privacy',
  'site.projects',
  'site.resume',
  'site.stack',
  'site.unmatched',
]);

export function isPublicPageOperation(operation: string): boolean {
  return publicPageOperations.has(operation);
}

export function isHttpOperation(value: unknown): value is HttpOperation {
  return typeof value === 'string' && reviewedHttp.has(value);
}

export function isRealtimeOperation(value: unknown): value is RealtimeOperation {
  return typeof value === 'string' && reviewedRealtime.has(value);
}

export function isJobOperation(value: unknown): value is JobOperation {
  return typeof value === 'string' && reviewedJobs.has(value);
}

export function featureForOperation(operation: unknown): TelemetryFeature | undefined {
  if (isHttpOperation(operation) || isRealtimeOperation(operation) || isJobOperation(operation)) {
    // Each catalog entry is checked against FeatureOperation.
    return operation.split('.', 1)[0] as TelemetryFeature;
  }

  return undefined;
}
