# Owner observability dashboard

Open **Observability** from the private workspace. The English route is
`/app/en/admin/observability` and the Spanish route is `/app/es/admin/observability`.
Both routes require a full, verified session for the configured owner.
Denied navigation redirects to the localized sign-in page.

The dashboard defaults to 24 hours. Choose a 1-, 6-, 24-, or 48-hour window,
then optionally select a feature and a backend operation. Feature selection
scopes backend and browser activity. Operation selection narrows the backend
charts and operation table. Browser error reports follow the time window.

The backend charts show volume, failure rate, and latency across 12 UTC
buckets. A bucket includes its start time. The next bucket owns the boundary,
and the last bucket includes the end of the window. Latency is nearest-rank
p50 and p95 in milliseconds. The **Not found** column counts HTTP 404s from
reviewed website and blog documents (including the feed and sitemap), app and
owner sign-in renders, and the `site.unmatched` and `app.unmatched` routes.
Page misses contribute to volume and latency. The failure rate divides rejected
and errored operations by the number of returned operations, excluding page
misses from both counts and including cancellations in the denominator.
API 404s, other rejections, and 5xx responses still count as failures.
Page misses are omitted before applying the Recent failures limit.
Expand a chart’s data table to read individual bucket values. Empty buckets
show zero volume and use a dash for rate and latency. Operations and buckets
containing only page misses show a dash for the rate.

Each of the six Jaeger searches returns up to 100 traces for its service,
span name, time window, and applicable attribute filters. A trace can appear
in more than one search and can contain multiple matching spans. The dashboard
flags searches with 100 distinct matching trace IDs. All counts describe the
returned sample. Jaeger’s storage configuration expires spans after 48 hours.
[Jaeger storage settings](../.railway/jaeger.yaml)

## Snapshot contract

`GET /api/admin/observability` accepts the following optional query parameters.

| Parameter   | Accepted values                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------ |
| `window`    | `1h`, `6h`, `24h`, and `48h`. Defaults to `24h`.                                                 |
| `feature`   | `api`, `app`, `auth`, `blog`, `contact`, `observability`, `realtime`, `site`, or `social_images` |
| `operation` | An exact operation name from the selected feature, such as `social_images.page.generate`         |

| Status | Result                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------- |
| 200    | `ready` with aggregates, recent reports and a saturation flag, or `disabled` when the query connection is unset |
| 400    | Unknown, repeated, or incompatible query parameters                                                             |
| 401    | No authenticated principal                                                                                      |
| 403    | The principal lacks verified owner access                                                                       |
| 502    | `query_error` for an invalid connection, timeout, oversized or malformed response, or a partial stream          |

The API applies the owner policy before querying and sets
`Cache-Control: private, no-store` and `Vary: Cookie`. The browser requests
the snapshot after rendering. Angular’s SSR response and hydration cache
contain no snapshot data.

`notFound` reports the page-miss count in backend operation groups and feature
buckets. Browser usage groups always report zero. The numeric `failureRate`
is zero when its denominator is zero.

The API runs six fixed searches. It searches `web-gateway` for
`http.request`, `realtime.operation`, `frontend.usage`, `frontend.flow`, and
`frontend.error`, and `worker` for `job.execute`. Static assets are exported
as `http.asset` and stay outside those searches. When selected, the feature
filters backend and browser activity searches, and the operation filters backend
searches through Jaeger v3’s `query.attributes` parameter. Browser error searches
use only the time window. The API also checks each returned span against its
search pair and applies the selected filters during aggregation. Searches share a five-second
deadline and a 2 MiB limit per response. The connection accepts a loopback or
Railway-private HTTP(S) base URL. An optional Basic-auth username and password
must be provided together. Trace ingestion and querying use separate settings.

## Data and consent

Backend capture uses reviewed operation and feature names, controlled outcomes,
and elapsed span durations regardless of browser sharing. Browser activity
records named page opens and the timing and outcome of two flows,
`signin_password` and `telemetry_example`. These spans require a live
automatic sharing grant, honor GPC and DNT, and have independent random trace
IDs.

The snapshot returns up to 20 recent failures per backend or activity section
and up to 50 browser error rows. A browser error row includes a UTC timestamp,
an allowed app, screen, error code and category, and a random trace ID. A
location, when available, includes verified build and asset fingerprints and
bounded line and column numbers. Signed correlation can associate an error
with its server request trace. For example, a report can show `web-app`,
`admin_observability`, and `request_failed` with the synthetic trace ID
`aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`.

The snapshot excludes URLs, query strings, credentials, account or resource
identifiers, network metadata, exception messages, stacks, form content, and
all other raw trace attributes. The browser error panel depends on exported
spans. A manual one-off error report uses the same capture pipeline and
leaves the grant as it was. Public visit counts have separate PostgreSQL
storage and retention. [Browser privacy](migration/browser-privacy.md) ·
[Visit analytics](migration/visit-analytics.md)

## Synthetic example and tests

**Run example** makes an owner-only `GET /api/admin/observability/example`.
It takes no inputs, returns HTTP 204, and records `observability.example`
as a server operation when tracing is enabled. With browser sharing enabled,
the browser can also send a `telemetry_example` flow containing its own
duration and outcome.

The API suites use synthetic responses to exercise denied sessions, timeouts,
partial streams and validation. The Playwright fixture uses an isolated
rootless Podman Compose collector on loopback for export-to-query checks.
The collector and its volume are removed at teardown.
