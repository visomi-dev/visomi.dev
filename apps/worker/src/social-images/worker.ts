import { Worker } from 'bullmq';

import type { Observability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import type { JobOperation } from '@visomi-stack/web-backend-shared/lib/observability/lib/http-operations';
import type {
  GeneratePageSocialImageJob,
  GenerateWebsiteSocialImagesJob,
} from '@visomi.dev/shared-social-images/types';
import {
  GENERATE_PAGE_SOCIAL_IMAGE_JOB_NAME,
  GENERATE_WEBSITE_SOCIAL_IMAGES_JOB_NAME,
  SOCIAL_IMAGE_QUEUE_NAME,
} from '@visomi.dev/shared-social-images/types';

import { workerConfig } from '../config';
import { createRedisConnection } from '../redis';

import { closeBrowser } from './browser';
import { processSocialImageJob } from './processor';

const operations = new Map<string, JobOperation>([
  [GENERATE_PAGE_SOCIAL_IMAGE_JOB_NAME, 'social_images.page.generate'],
  [GENERATE_WEBSITE_SOCIAL_IMAGES_JOB_NAME, 'social_images.website.generate'],
]);

function readJobData(data: unknown): { traceContext?: unknown; payload: unknown } {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { payload: data };
  }

  const { traceContext, ...payload } = data as Record<string, unknown>;

  return { traceContext, payload };
}

const startSocialImageWorker = (observability: Observability) => {
  const connection = createRedisConnection(workerConfig.redisUrl);
  const worker = new Worker<GeneratePageSocialImageJob | GenerateWebsiteSocialImagesJob>(
    SOCIAL_IMAGE_QUEUE_NAME,
    async (job) => {
      // Keep the existing strict processor schemas for the domain payload.
      const { traceContext, payload } = readJobData(job.data);

      return observability.runJob(
        traceContext,
        () => processSocialImageJob(job.name, payload, workerConfig.chromiumExecutablePath),
        operations.get(job.name),
      );
    },
    {
      connection,
      concurrency: workerConfig.concurrency,
    },
  );

  worker.on('completed', () => {
    console.log('[ worker ] social image job completed');
  });
  worker.on('error', () => {
    console.error('[ worker ] queue unavailable');
  });

  worker.on('failed', () => {
    console.error('[ worker ] social image job failed');
  });

  const close = async () => {
    try {
      await worker.close();
    } finally {
      await closeBrowser();
    }
  };

  return { close, worker };
};

export { startSocialImageWorker };
