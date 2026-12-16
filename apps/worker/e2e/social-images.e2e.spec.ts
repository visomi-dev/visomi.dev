import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { workspaceRoot } from '@nx/devkit';
import { expect, test } from '@playwright/test';
import { runTestCompose, type TestCompose } from '@visomi-stack/dev-testing/lib/compose';
import { Queue, QueueEvents } from 'bullmq';
import sharp from 'sharp';

import { socialImageRedisOptions } from '@visomi.dev/shared-social-images/redis';
import { socialImagePageInput } from '@visomi.dev/shared-social-images/validation';

import packageJson from '../package.json';

test('compiled gateway and worker validate, generate, deduplicate and recover after Redis interruption', async ({
  request,
}) => {
  const root = resolve(workspaceRoot, 'tmp/worker-fixture');
  const awaitedResult1 = await readFile(resolve(root, 'fixture.json'), 'utf8');
  const fixture = JSON.parse(awaitedResult1) as {
    redisUrl: string;
    compose: TestCompose;
    query: string;
  };
  const connection = socialImageRedisOptions(fixture.redisUrl);
  const queue = new Queue('social-images', { connection });
  const events = new QueueEvents('social-images', { connection });

  queue.on('error', () => {
    /* Redis outage is asserted through the HTTP result. */
  });
  events.on('error', () => {
    /* Redis outage is asserted through the HTTP result. */
  });
  const endpoint = '/api/internal/social-images/page';
  const headers = { authorization: 'Bearer synthetic-internal-social-image-token-32-bytes' };
  const data = { runId: 'synthetic-run', target: { locale: 'es', page: 'home' } };

  console.info('worker_e2e_phase: connections');
  const queueClient = await queue.client;
  const eventsClient = await events.client;

  try {
    console.info('worker_e2e_phase: validation');
    const denied = await request.post(endpoint, { data });

    expect(denied.status()).toBe(403);
    expect(denied.headers()['cache-control']).toBe('no-store');
    const traversal = await request.post(endpoint, { headers, data: { ...data, runId: '../escape' } });

    expect(traversal.status()).toBe(400);
    const oversized = await request.post('/api/internal/social-images/website', {
      headers,
      data: { targets: Array(11).fill(data.target) },
    });

    expect(oversized.status()).toBe(400);
    // A direct Redis producer cannot bypass worker validation.
    const invalid = await queue.add('generate-page-social-image', { ...data, runId: '../escape' }, { attempts: 3 });

    await expect(invalid.waitUntilFinished(events, 10000)).rejects.toThrow('social_image_input_invalid');

    const failed = await queue.getJob(invalid.id!);

    expect(failed?.attemptsMade).toBe(1);
    const invalidWebsite = await queue.add('generate-website-social-images', ['synthetic-invalid-input']);

    await expect(invalidWebsite.waitUntilFinished(events, 10000)).rejects.toThrow('social_image_input_invalid');

    const unknown = await queue.add('synthetic-unsupported', data);

    await expect(unknown.waitUntilFinished(events, 10000)).rejects.toThrow('social_image_job_invalid');

    console.info('worker_e2e_phase: generation');
    const generated = await request.post(endpoint, { headers, data });

    expect(generated.status()).toBe(200);
    const result = await generated.json();

    expect(result.result.artifacts).toHaveLength(1);
    expect(result.promotion.copied).toHaveLength(2);
    for (const prefix of ['apps/web/site/public', 'dist/apps/web/site/client']) {
      const png = await sharp(resolve(root, prefix, 'images/seo/es/home.png')).metadata();

      expect(png).toMatchObject({ format: 'png', width: 1200, height: 630 });
    }
    const duplicate = await request.post(endpoint, { headers, data });

    expect(duplicate.status()).toBe(200);
    const awaitedResult2 = await duplicate.json();

    expect(awaitedResult2.jobId).toBe(result.jobId);
    const job = await queue.getJob(result.jobId);

    expect(job?.attemptsMade).toBe(1);
    expect(JSON.stringify(job?.data)).toBe(JSON.stringify(data));
    expect(socialImagePageInput.parse(job?.data)).toEqual(data);

    // Jobs created before trace propagation still execute, including the website variant.
    const legacy = await queue.add('generate-website-social-images', {
      runId: 'synthetic-legacy-run',
      targets: [data.target],
    });
    const legacyResult = await legacy.waitUntilFinished(events, 10000);

    expect(legacyResult.artifacts).toHaveLength(1);
    const parent = JSON.parse(job!.opts.telemetry!.metadata!) as { traceId: string; spanId: string };

    expect(parent.traceId).toMatch(/^[a-f0-9]{32}$/);

    const deniedRun = await request.get('/api/internal/social-images/runs/' + data.runId);

    expect(deniedRun.status()).toBe(403);

    const retryData = { ...data, runId: 'synthetic-retry-run' };
    const blockedRun = resolve(root, 'tmp/og-images', retryData.runId);

    await mkdir(resolve(blockedRun, '..'), { recursive: true });

    await writeFile(blockedRun, 'synthetic-obstruction');

    const queued = await request.post(endpoint + '?wait=false', { headers, data: retryData });

    expect(queued.status()).toBe(202);

    const { jobId } = await queued.json();
    const retryJob = await queue.getJob(jobId);

    expect(retryJob).toBeDefined();

    await expect(retryJob!.waitUntilFinished(events, 12000)).rejects.toThrow();

    await rm(blockedRun);

    const retried = await request.post(endpoint, { headers, data: retryData });

    expect(retried.status()).toBe(200);
    const retriedResult = await retried.json();

    expect(retriedResult.jobId).toBe(jobId);

    const retryParent = JSON.parse(retryJob!.opts.telemetry!.metadata!) as { traceId: string; spanId: string };

    await expect
      .poll(
        async () => {
          const trace = await traceSpans(fixture.query, retryParent.traceId);

          return trace
            .filter((span) => span.name === 'job.execute')
            .map(({ attributes }) => attributes['outcome'])
            .sort();
        },
        { timeout: 15000 },
      )
      .toEqual(['error', 'error', 'error', 'success']);

    for (const [context, attempts] of [
      [parent, 1],
      [retryParent, 4],
    ] as const) {
      const trace = await traceSpans(fixture.query, context.traceId);
      const enqueue = trace.find((span) => span.name === 'http.request');

      expect(enqueue).toMatchObject({
        service: 'web-gateway',
        id: context.spanId,
        attributes: {
          feature: 'social_images',
          operation: 'social_images.page.enqueue',
          outcome: 'success',
          'error.category': 'none',
        },
      });
      const jobs = trace.filter((span) => span.name === 'job.execute');

      expect(jobs).toHaveLength(attempts);
      expect(new Set(jobs.map((span) => span.id)).size).toBe(attempts);

      for (const attempt of jobs) {
        expect(attempt.service).toBe('worker');
        expect(attempt.version).toBe(packageJson.version);
        expect(attempt.parent).toBe(context.spanId);
        expect(attempt.attributes).toEqual({
          feature: 'social_images',
          operation: 'social_images.page.generate',
          outcome: attempt.attributes['outcome'],
          'error.category': attempt.attributes['outcome'] === 'success' ? 'none' : 'internal',
        });
      }

      expect(JSON.stringify(trace)).not.toMatch(
        /synthetic-(?:run|retry|internal)|images\/seo|manifest\.json|127\.0\.0\.1/,
      );
      expect(JSON.stringify(trace)).not.toContain(jobId);
    }

    const recoveryData = { ...data, runId: 'synthetic-recovery' };

    console.info('worker_e2e_phase: redis-stop');

    await runTestCompose(fixture.compose, ['stop', 'redis']);

    const started = Date.now();

    console.info('worker_e2e_phase: unavailable-request');
    const unavailable = await request.post(endpoint, { headers, data: recoveryData });

    expect(unavailable.status()).toBe(503);
    expect(Date.now() - started).toBeLessThan(10000);
    const awaitedResult3 = await unavailable.json();

    expect(awaitedResult3).toEqual({ error: 'social_images_unavailable' });

    console.info('worker_e2e_phase: redis-start');

    await runTestCompose(fixture.compose, ['start', 'redis']);

    const binding = await runTestCompose(fixture.compose, ['port', 'redis', '6379']);
    const restoredPort = /(?:127\.0\.0\.1:)?(\d+)\s*$/.exec(binding.stdout)?.[1];

    console.info('worker_e2e_phase: stable-address');
    expect(restoredPort).toBe(new URL(fixture.redisUrl).port);

    console.info('worker_e2e_phase: redis-readiness');

    // Observe Redis readiness without consuming the production HTTP rate-limit budget.
    await expect
      .poll(
        async () => {
          const result = await runTestCompose(fixture.compose, ['exec', '-T', 'redis', 'redis-cli', 'ping']);

          return result.stdout.trim();
        },
        { timeout: 30000, intervals: [1000, 2000, 3000] },
      )
      .toBe('PONG');

    console.info('worker_e2e_phase: recovery');

    await expect
      .poll(
        async () => {
          const retried = await request.post(endpoint, { headers, data: recoveryData });

          return retried.status();
        },
        { timeout: 30000, intervals: [10000] },
      )
      .toBe(200);
  } finally {
    console.info('worker_e2e_phase: cleanup');
    // These clients belong only to this test. Do not wait for QUIT on an offline service.
    queueClient.disconnect();
    eventsClient.disconnect();

    await events.close();
  }
});

type OtelAttribute = { key: string; value: { stringValue?: string; intValue?: string } };

async function traceSpans(query: string, traceId: string) {
  const response = await fetch(`${query}/api/v3/traces/${traceId}?raw_traces=true`);
  const body = await response.text();

  if (!response.ok) {
    return [];
  }

  const rows = body.trim().split('\n');
  const attributes = (entries: OtelAttribute[]) =>
    Object.fromEntries(entries.map(({ key, value }) => [key, value.stringValue ?? value.intValue]));

  return rows.flatMap((line) => {
    const record = JSON.parse(line) as {
      result?: {
        resourceSpans: {
          resource: { attributes: OtelAttribute[] };
          scopeSpans: {
            spans: { name: string; spanId: string; parentSpanId?: string; attributes: OtelAttribute[] }[];
          }[];
        }[];
      };
    };

    return (
      record.result?.resourceSpans.flatMap(({ resource, scopeSpans }) =>
        scopeSpans.flatMap(({ spans }) =>
          spans.map((span) => ({
            name: span.name,
            id: span.spanId,
            parent: span.parentSpanId,
            service: attributes(resource.attributes)['service.name'],
            version: attributes(resource.attributes)['service.version'],
            attributes: attributes(span.attributes),
          })),
        ),
      ) ?? []
    );
  });
}
