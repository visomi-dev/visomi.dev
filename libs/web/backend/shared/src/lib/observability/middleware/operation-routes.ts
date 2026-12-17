import { Router } from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';

import type { HttpOperation } from '../lib/http-operations';

import { setHttpOperation } from './http';

export function operationRoutes(
  routes: readonly (readonly [method: string, path: string, operation: HttpOperation])[],
  fallback?: HttpOperation,
): RequestHandler {
  const router = Router();

  if (fallback) {
    router.use((_request, response, next) => {
      setHttpOperation(response, fallback);
      next();
    });
  }

  for (const [method, path, operation] of routes) {
    router.all(path, (request, response, next) => {
      if (request.method !== method && !(method === 'GET' && request.method === 'HEAD')) {
        next('route');

        return;
      }

      setHttpOperation(response, operation);
      next('router');
    });
  }

  // Express decodes route parameters while matching. Leave malformed URLs to the actual handler.
  const skipMalformedMatch: ErrorRequestHandler = (_error, _request, _response, next) => next('router');

  router.use(skipMalformedMatch);

  return router;
}

export const browserOperationRoutes: RequestHandler = operationRoutes([
  ['GET', '/telemetry/config', 'observability.browser.config'],
  ['POST', '/telemetry/errors', 'observability.browser.errors'],
  ['POST', '/telemetry/performance', 'observability.browser.performance'],
  ['POST', '/telemetry/activity', 'observability.browser.activity'],
]);

export function applicationOperation(path: string): HttpOperation {
  const admin = /^\/app\/(?:en|es)\/admin(?:\/(.*))?$/.exec(path)?.[1]?.replace(/\/$/, '');

  switch (admin) {
    case 'auth/sign-in':
      return 'auth.owner.render';
    case 'dashboard':
      return 'app.contacts.render';
    case 'visits':
      return 'app.visits.render';
    case 'observability':
      return 'app.observability.render';
    default:
      return admin && /^contacts\/[^/]+$/.test(admin) ? 'app.contact.render' : 'app.unmatched';
  }
}
