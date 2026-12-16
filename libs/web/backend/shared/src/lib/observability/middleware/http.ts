import type { ServerResponse } from 'node:http';

import type { RequestHandler } from 'express';

import { isHttpOperation, type HttpOperation } from '../lib/http-operations';
import type { Observability } from '../lib/observability';

export { httpErrorHandler as operationalErrorHandler } from '../../http/http-error-handler';

const ownershipKey = Symbol.for('visomi-stack.http-observability.v1');

type Ownership = ReturnType<Observability['beginHttp']> & { operation?: HttpOperation };
type InstrumentedResponse = ServerResponse & { [ownershipKey]?: Ownership };

export function httpObservability(observability: Observability): RequestHandler {
  return (_request, response, next) => {
    const instrumented: InstrumentedResponse = response;
    const existing = instrumented[ownershipKey];

    if (existing) {
      existing.run(next);

      return;
    }

    const request: Ownership = observability.beginHttp();

    instrumented[ownershipKey] = request;
    request.run(() => {
      const ids = observability.correlation();

      if (ids) {
        response.setHeader('x-request-id', ids.requestId);
      }

      const complete = () => {
        response.off('finish', complete);
        response.off('close', complete);
        const status = response.statusCode;
        const outcome = !response.writableFinished
          ? 'aborted'
          : status >= 500
            ? 'server_error'
            : status >= 400
              ? 'client_error'
              : 'success';

        request.finish(
          outcome,
          response.headersSent || response.writableFinished ? status : undefined,
          request.operation,
        );
      };

      response.once('finish', complete);
      response.once('close', complete);
      next();
    });
  };
}

export function setHttpOperation(response: ServerResponse, operation: HttpOperation): void {
  const request = (response as InstrumentedResponse)[ownershipKey];

  if (request && isHttpOperation(operation)) {
    request.operation = operation;
  }
}
