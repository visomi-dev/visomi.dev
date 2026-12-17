import { initializeObservability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';

import packageJson from '../package.json';

import { startSocialImageWorker } from './social-images/worker';

const bootstrap = async () => {
  const observability = initializeObservability({
    service: 'worker',
    version: packageJson.version,
    environment: process.env.NODE_ENV,
  });

  try {
    const { close } = startSocialImageWorker(observability);
    let stopping = false;
    const shutdown = async () => {
      if (stopping) {
        return;
      }

      stopping = true;

      try {
        await close();

        observability.event('runtime.stopped');
      } catch {
        observability.event('runtime.failed', 'shutdown_failed');
        process.exitCode = 1;
      } finally {
        const flushed = await observability.shutdown();

        if (!flushed) {
          process.exitCode = 1;
        }
      }
    };

    process.once('SIGINT', () => void shutdown());
    process.once('SIGTERM', () => void shutdown());
    observability.event('runtime.started');
    console.log('[ worker ] social image worker ready');
  } catch (error) {
    observability.event('runtime.failed', 'startup_failed');

    await observability.shutdown();

    throw error;
  }
};

void bootstrap().catch(() => {
  console.error('[ worker ] failed to bootstrap worker');
  process.exitCode = 1;
});
