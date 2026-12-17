export const syntheticFailureTraceId = 'b'.repeat(32);
export const syntheticTraceMarker = 'SYNTHETIC_JAEGER_PRIVATE_MARKER';

const httpTraceIds = ['a'.repeat(32), syntheticFailureTraceId];
const otherTraceIds: Record<string, readonly string[]> = {
  'frontend.flow': ['c'.repeat(32), 'd'.repeat(32)],
  'frontend.error': ['1'.repeat(32), '2'.repeat(32)],
  'job.execute': ['3'.repeat(32), '4'.repeat(32)],
};
const stringAttribute = (key: string, stringValue: string) => ({ key, value: { stringValue } });

export function syntheticJaegerTrace(operation: string, start = Date.now() - 1_000) {
  const http = operation === 'http.request';
  const traceIds = http ? httpTraceIds : (otherTraceIds[operation] ?? []);
  const service = operation === 'job.execute' ? 'worker' : 'web-gateway';
  const failedOutcome = http ? 'rejected' : 'error';
  const attributes: unknown[] =
    {
      'http.request': [
        stringAttribute('operation', 'observability.example'),
        stringAttribute('feature', 'observability'),
      ],
      'frontend.flow': [
        stringAttribute('flow', 'telemetry_example'),
        { key: 'duration_ms', value: { intValue: '121' } },
      ],
      'job.execute': [
        stringAttribute('operation', 'social_images.page.generate'),
        stringAttribute('feature', 'social_images'),
      ],
      'frontend.error': [
        stringAttribute('frontend.application', 'web-app'),
        stringAttribute('frontend.error.code', 'request_failed'),
        stringAttribute('frontend.error.kind', 'TypeError'),
        stringAttribute('frontend.screen', 'admin_observability'),
      ],
    }[operation] ?? [];

  return {
    result: {
      resourceSpans: [
        {
          resource: { attributes: [stringAttribute('service.name', service)] },
          scopeSpans: [
            {
              spans: (http ? [1, 2, 3] : [1, 2]).map((index) => ({
                name: operation,
                traceId: index === 3 ? 'e'.repeat(32) : traceIds[index - 1],
                spanId: String(index).repeat(16),
                startTimeUnixNano: `${start + index}000000`,
                endTimeUnixNano: `${start + (index === 1 ? 21 : 102)}000000`,
                attributes: [
                  ...(index === 3
                    ? [stringAttribute('operation', 'auth.session.read'), stringAttribute('feature', 'auth')]
                    : attributes),
                  stringAttribute('outcome', index === 2 ? failedOutcome : 'success'),
                  stringAttribute('url.full', `https://example.test/${syntheticTraceMarker}`),
                  stringAttribute('user.email', `${syntheticTraceMarker}@example.test`),
                ],
                status: { message: syntheticTraceMarker },
              })),
            },
          ],
        },
      ],
    },
  };
}
