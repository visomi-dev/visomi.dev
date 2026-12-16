import type { Request, RequestHandler } from 'express';
import type { Pool } from 'pg';

import type { Database } from '@visomi-stack/backend-shared/lib/database/database';
import type { MailTransport } from '@visomi-stack/backend-shared/lib/mail/smtp';
import type { RealtimePublisher } from '@visomi-stack/backend-shared/lib/realtime';
import type { Observability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import type { VisitAnalytics } from '@visomi-stack/web-backend-shared/lib/analytics/visits';
import type { PrivateMetrics } from '@visomi-stack/web-backend-shared/lib/observability/lib/private-metrics';

import type { AuthSnapshot } from './application-module';

// The gateway depends on the compiled public surface, not API source or auth internals.
export type EmbeddedAuthentication = {
  middleware: RequestHandler[];
  snapshot?: (request: Request) => AuthSnapshot;
  googleEnabled?: boolean;
  realtime?: {
    origin: string;
    readSession: RequestHandler;
    readUser(serialized: unknown): Promise<string | null>;
    watchExpiration(sessionId: string, requestId: string): Promise<number>;
  };
};
export type ApiModule = {
  apiOperationRoutes: RequestHandler;
  createApp(options: {
    observability?: Observability;
    privateMetrics?: PrivateMetrics;
    visits?: Pick<VisitAnalytics, 'summary'>;
    basePath?: string;
    pool?: Pool;
    auth?: EmbeddedAuthentication;
    authMode: 'inherited';
    errorMode: 'inherited';
    helmetMode: 'inherited';
  }): RequestHandler;
  authConfig(input: {
    origin: string;
    rpId: string;
    secret: string;
    googleClientId?: string;
    totpKey?: string;
  }): unknown;
  createAuthentication(input: {
    database: Database;
    pool: Pool;
    config: unknown;
    mail?: MailTransport;
    realtimePublisher?: RealtimePublisher;
  }): EmbeddedAuthentication;
};

export function resolveApiModule(namespace: unknown): ApiModule {
  if (!namespace || typeof namespace !== 'object') {
    throw new Error('api_module_invalid');
  }

  const candidate = ('default' in namespace ? namespace.default : namespace) as Partial<ApiModule> | null;

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    typeof candidate.createApp !== 'function' ||
    typeof candidate.apiOperationRoutes !== 'function' ||
    typeof candidate.authConfig !== 'function' ||
    typeof candidate.createAuthentication !== 'function'
  ) {
    throw new Error('api_module_invalid');
  }

  return candidate as ApiModule;
}

export async function loadApi(entry: URL): Promise<ApiModule> {
  if (entry.protocol !== 'file:' || !entry.pathname.endsWith('/app.js') || entry.search || entry.hash) {
    throw new Error('api_entry_invalid');
  }

  const namespace: unknown = await import(entry.href);

  return resolveApiModule(namespace);
}
