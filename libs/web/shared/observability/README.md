# Browser error reporting

Portable TypeScript capture policy and browser reporter used by Angular and Astro.
Error reporting is independent of framework SDKs. Astro defers the reporter
until a grant or an unexpected error. Both surfaces use the same origin-local
choice. Automatic visits, activity, error reports and performance default to off and honor
revocation, GPC and DNT. The choice is stored in local storage and stays in the
browser. The default and enabled JavaScript budgets are checked by the portfolio's
browser tests.

Reports contain fixed application, error code, error kind and screen names. Code
locations contain only the SHA-256 fingerprint of a deployed JavaScript asset and
positive line/column numbers. The receiving executable independently verifies the
asset and source position. Raw exception messages, stacks, URLs, request/response
bodies, cookies, credentials, customer identifiers and navigation history are not
transmitted. Build asset hashes identify code, never customers.

The reporter listens for `error` and `unhandledrejection`. Angular also forwards
framework failures through `ErrorHandler` and explicitly observes same-origin API
failures through an HTTP interceptor. Same-origin API network errors and HTTP 5xx
are reportable only with a live grant. Expected HTTP responses do not queue manual
reports. Uncaught exceptions and rejections can be previewed, sent individually
or discarded when automatic reporting is off. The queue holds at most five
sanitized summaries for five minutes in memory.

Reporting uses same-origin `/telemetry/config` and `/telemetry/errors`, omits
credentials and referrers, rejects redirects and never contacts Jaeger directly.
Configuration failures disable transmission. There are at most five attempts per
minute per reporter, duplicate suppression and no retries or persistent storage.
Reporting permits are refreshed on demand after four minutes. Transport failures
do not generate further telemetry or change application error propagation.

The server intake and consent behavior are documented in
[the browser privacy guide](../../../../docs/migration/browser-privacy.md).

## Browser performance

Performance starts only on a new document with a current grant. Angular and Astro
share this lifecycle. SSR never starts browser observers. Timing capture uses the
pinned OpenTelemetry `NavigationTimingInstrumentation`, disconnectable browser
`PerformanceObserver` instances and a local logs provider. The pinned 0.9 API uses
`setLoggerProvider()` followed by `enable()`.

Only CLS, FCP, INP, LCP, TTFB, DOM interactive, DOM content loaded, load completion,
and Angular route transition durations are accepted. Timings are milliseconds (two decimals); CLS is dimensionless (four
decimals). Values must be finite and nonnegative, with a five-minute timing cap
and CLS cap of 10. A synchronous adapter copies only these names and numbers before
the local SDK creates records. It drops original timestamps, URLs, IDs, attribution,
DOM elements, bodies, resource metadata, and arbitrary fields. No global provider,
resource detector, session ID, console/error instrumentation, click tracking, or
trace propagation is installed. Web Vitals may observe rendering and input locally
to calculate aggregates; no target or interaction detail is retained or sent.

Document reports describe the document and its initial fixed screen category.
INP requires an interaction, and some final vitals are emitted
only when the document becomes hidden. Unsupported measurements are omitted.
Delivery after page departure remains best effort. Revocation disconnects observers,
disables the navigation instrument and shuts down the local provider. A new grant in
the same document cannot re-enable these observers.

Angular additionally subscribes to its Router only after performance opt-in. After
the first successful navigation, it measures `NavigationStart` to `NavigationEnd`,
`NavigationCancel`, or `NavigationError`. The fixed metric names are
`route_completed`, `route_cancelled`, and `route_failed`; only elapsed milliseconds
enter the same filtered local SDK. Initial navigation and skipped navigations are
excluded. Redirects that cancel a navigation finish that attempt and start a new
operation. The adapter keeps only one active numeric navigation ID and monotonic
start time locally; neither crosses the telemetry boundary. It does not inspect URLs,
route names, parameters, fragments, cancellation reasons, errors, or router snapshots.
The initial document screen remains the category for all reports, so transitions
cannot produce a history of visited screens. Timing includes router guards,
resolvers, lazy loading and activation, but does not claim to measure final paint.
Angular destruction unsubscribes the adapter. Astro route metrics are rejected.

`/telemetry/performance` reuses same-origin permits and strict intake validation.
It has a separate browser budget of 12 attempts per minute, preserving the existing
five-attempt error budget. Performance has its own fixed 120-request process budget,
independent of the existing error/configuration budget. There are no retries or
browser persistence. The server emits approved
`frontend.performance` spans via its existing private OTLP exporter and records
histograms for configured metric readers. The owner dashboard summarizes
backend traces, browser activity and browser errors. [Dashboard contract and privacy](../../../../docs/observability-dashboard.md)

## Feature activity

`POST /telemetry/activity` uses the existing same-origin signed permit and
a separate 120-request per minute process budget. GPC or DNT discards the POST
with status 204. Accepted usage carries `kind: usage` and one event name
(`site_opened`, `blog_opened`, `auth_opened`, `app_opened`, or
`observability_opened`). Timed flows carry `kind: flow`, a name (`signin_password` or `telemetry_example`), an outcome (`success`, `error`, or `cancelled`),
and an integer duration in milliseconds, up to one hour. Activity has no
correlation token and produces independent `frontend.usage` or `frontend.flow`
spans. The browser checks the same grant again before sending.

Run `pnpm nx test web-shared-observability` for capture and transport tests.
