import { fileURLToPath } from 'node:url';

import type { RemotePattern } from 'astro';
import type { NextFunction, Request, Response } from 'express';

import type { DatabaseResource } from '@visomi-stack/backend-shared/lib/database/database';

type SiteHandler = (
  request: Request,
  response: Response,
  next: NextFunction,
  locals: { database: DatabaseResource | null },
  additionalAllowedDomains?: RemotePattern[],
) => unknown;

export type SiteModule = { handler: SiteHandler; clientDirectory: string };

export function resolveSiteHandler(namespace: unknown): SiteHandler {
  if (
    !namespace ||
    typeof namespace !== 'object' ||
    !('handler' in namespace) ||
    typeof namespace.handler !== 'function'
  ) {
    throw new Error('site_module_invalid');
  }

  return namespace.handler as SiteHandler;
}

export async function loadSite(entry: URL, publicUrl?: URL): Promise<SiteModule> {
  if (entry.protocol !== 'file:' || !entry.pathname.endsWith('/server/entry.mjs') || entry.search || entry.hash) {
    throw new Error('site_entry_invalid');
  }

  const namespace: unknown = await import(entry.href);
  const handler = resolveSiteHandler(namespace);
  const clientDirectory = fileURLToPath(new URL('../client/', entry));

  if (publicUrl?.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(publicUrl.hostname)) {
    return { handler, clientDirectory };
  }

  // The browser fixture chooses its loopback port at runtime, after Astro builds its manifest.
  const allowedDomains = [{ hostname: publicUrl.hostname, protocol: 'http', port: publicUrl.port }];

  return {
    handler: (request, response, next, locals) => handler(request, response, next, locals, allowedDomains),
    clientDirectory,
  };
}
