import type { Server } from 'node:http';

import type { Observability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import type { RealtimeRuntime } from '@visomi-stack/backend-shared/lib/realtime';

import type { EmbeddedAuthentication } from './api-module';

type RealtimeModule = {
  attachRealtimeServer(
    server: Server,
    access: NonNullable<EmbeddedAuthentication['realtime']>,
    observability?: Observability,
  ): RealtimeRuntime;
};

export async function loadRealtime(entry: URL): Promise<RealtimeModule> {
  return import(entry.href);
}
