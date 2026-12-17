import { Router } from 'express';
import { z } from 'zod';

import { defineRoute, routes } from '@visomi-stack/web-backend-shared/lib/http/contracts';
import { HttpError } from '@visomi-stack/web-backend-shared/lib/http/http-error';
import { featureForOperation } from '@visomi-stack/web-backend-shared/lib/observability/lib/http-operations';
import { telemetryFeatures } from '@visomi-stack/web-shared-observability/lib/features';
import {
  browserErrorLimit,
  telemetryFailureCategories,
  telemetryWindows,
} from '@visomi-stack/web-shared-observability/lib/jaeger-traces';
import {
  applications,
  browserErrorCodes,
  browserErrorKinds,
  screens,
} from '@visomi-stack/web-shared-observability/lib/contract';

import { commonErrors, cookieSecurity } from '../auth/shared/contracts';
import { requireOwner, type OwnerConfig } from '../contact/owner';

import { createObservabilityQuery } from './jaeger';

export const observabilityPath = '/admin/observability';
const featureSchema = z.enum(telemetryFeatures);
const at = z.number().int().describe('Unix microseconds');
const rangeTime = z.number().int().describe('Unix milliseconds');
const metrics = z.object({
  count: z.number().int(),
  failed: z.number().int(),
  cancelled: z.number().int(),
  notFound: z.number().int().nonnegative().describe('HTTP 404s from reviewed page operations'),
  failureRate: z.number(),
  p50: z.number().nullable(),
  p95: z.number().nullable(),
});
const section = z.object({
  groups: z.array(
    metrics.extend({
      key: z.string(),
      kind: z.enum(['operation', 'flow', 'event']),
      name: z.string(),
      feature: featureSchema,
    }),
  ),
  failures: z.array(
    z.object({
      key: z.string(),
      feature: featureSchema,
      name: z.string(),
      category: z.enum(telemetryFailureCategories),
      count: z.number().int().positive(),
      traceId: z
        .string()
        .regex(/^(?!0+$)[a-f0-9]{32}$/)
        .describe('Example trace ID from the latest occurrence'),
      at: at.describe('Latest occurrence in Unix microseconds'),
    }),
  ),
});
const snapshotContract = defineRoute({
  method: 'get',
  path: '/',
  operationId: 'observability_snapshot',
  summary: 'Read bounded backend and browser telemetry from Jaeger',
  description: 'Requires a full verified session matching the configured owner. Responses are private and no-store.',
  tags: ['observability'],
  security: cookieSecurity,
  request: z.object({
    query: z.strictObject({
      window: z.enum(telemetryWindows).default('24h'),
      feature: featureSchema.optional(),
      operation: z
        .string()
        .max(128)
        .refine((name) => featureForOperation(name) !== undefined)
        .optional(),
    }),
  }),
  responses: {
    400: commonErrors[400],
    401: commonErrors[401],
    403: commonErrors[403],
    200: {
      description: 'Bounded aggregates and grouped recent failures, or disabled if the private query URL is unset.',
      content: {
        'application/json': {
          schema: z.discriminatedUnion('state', [
            z.object({ state: z.literal('disabled') }),
            z.object({
              state: z.literal('ready'),
              limited: z.boolean(),
              coveredRange: z
                .object({ start: rangeTime, end: rangeTime })
                .nullable()
                .optional()
                .describe('Common UTC range when limited. Null means no complete interval is available.'),
              backend: section.extend({
                operations: z.array(z.string()),
                series: z.array(z.object({ feature: featureSchema, buckets: z.array(metrics.extend({ at })) })),
              }),
              usage: section,
              browserErrors: z
                .array(
                  z.object({
                    at,
                    application: z.enum(applications),
                    screen: z.enum(screens),
                    code: z.enum(browserErrorCodes),
                    kind: z.enum(browserErrorKinds),
                    traceId: z.string().regex(/^(?!0+$)[a-f0-9]{32}$/),
                    release: z
                      .string()
                      .regex(/^[a-f0-9]{64}$/)
                      .optional(),
                    location: z
                      .object({
                        asset: z.string().regex(/^[a-f0-9]{64}$/),
                        line: z.number().int().min(1).max(1_000_000),
                        column: z.number().int().min(1).max(1_000_000),
                      })
                      .optional(),
                  }),
                )
                .max(browserErrorLimit),
            }),
          ]),
        },
      },
    },
    502: {
      description: 'Private trace query is unavailable.',
      content: { 'application/json': { schema: z.object({ state: z.literal('query_error') }) } },
    },
  },
});
const exampleContract = defineRoute({
  method: 'get',
  path: '/example',
  operationId: 'observability_example',
  summary: 'Run a synthetic operation with no inputs or writes',
  description: 'Requires a full verified session matching the configured owner. Responses are private and no-store.',
  tags: ['observability'],
  security: cookieSecurity,
  request: z.object({ query: z.strictObject({}) }),
  responses: {
    400: commonErrors[400],
    204: { description: 'Synthetic operation completed.' },
    401: commonErrors[401],
    403: commonErrors[403],
  },
});

export const observabilityContracts = [snapshotContract, exampleContract].map((contract) => ({
  ...contract,
  path: contract.path === '/' ? observabilityPath : observabilityPath + contract.path,
}));

export function createObservabilityRouter(owner: OwnerConfig, environment: NodeJS.ProcessEnv) {
  const router = Router();
  const query = createObservabilityQuery(environment);

  router.use(requireOwner(owner));
  routes.register(router, [
    {
      contract: snapshotContract,
      handler: async (_request, response, { query: selection }) => {
        if (selection.operation && featureForOperation(selection.operation) !== selection.feature) {
          throw new HttpError(400, 'request_invalid');
        }

        const result = await query(selection);

        response.status(result.state === 'query_error' ? 502 : 200).json(result);
      },
    },
    { contract: exampleContract, handler: (_request, response) => response.status(204).end() },
  ]);

  return router;
}
