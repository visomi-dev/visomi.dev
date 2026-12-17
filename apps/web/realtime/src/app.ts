import type { IncomingMessage, Server as HttpServer } from 'node:http';

import type { Request, RequestHandler, Response, NextFunction } from 'express';
import { Server } from 'socket.io';

import {
  currentObservability,
  type Observability,
} from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import type { RealtimeRuntime } from '@visomi-stack/backend-shared/lib/realtime';

import { attachDeviceApprovals, type DeviceApprovalAccess } from './devices/approval';
import { realtimeObserver } from './observability';
import { attachSessionChannel, type ReadSessionUser } from './session/channel';

export type RealtimeAccess = DeviceApprovalAccess & {
  origin: string;
  readSession: RequestHandler;
  readUser: ReadSessionUser;
};

export function attachRealtimeServer(
  server: HttpServer,
  access: RealtimeAccess,
  observability = currentObservability(),
): RealtimeRuntime {
  const origin = new URL(access.origin).origin;
  const io = new Server(server, {
    path: '/socket.io',
    serveClient: false,
    transports: ['websocket'],
    allowRequest: (request, next) => next(null, request.headers.origin === origin),
    maxHttpBufferSize: 4096,
    connectTimeout: 5000,
  });

  type Finish = ReturnType<Observability['beginRealtime']>['finish'];
  const pending = new WeakMap<IncomingMessage, Finish>();
  const finishHandshake = (request: IncomingMessage, outcome: Parameters<Finish>[0], status?: number) => {
    const finish = pending.get(request);

    pending.delete(request);
    finish?.(outcome, status);
  };

  io.engine.on('connection', (socket) => finishHandshake(socket.request, 'success'));
  io.engine.on('connection_error', ({ req, code }: { req: IncomingMessage; code: number }) =>
    finishHandshake(req, 'client_error', code === 4 ? 403 : 400),
  );
  io.engine.use((request: Request, response: Response, next: NextFunction) => {
    const operation = observability?.beginRealtime('realtime.handshake');
    const readSession = () =>
      access.readSession(request, response, (error) => {
        if (error) {
          finishHandshake(request, 'server_error');
        }

        next(error);
      });

    if (!operation) {
      readSession();

      return;
    }

    const close = () => finishHandshake(request, 'aborted');

    request.socket.once('close', close);
    pending.set(request, (outcome, status) => {
      request.socket.off('close', close);
      operation.finish(outcome, status);
    });
    operation.run(readSession);
  });
  const observe = realtimeObserver(observability);
  const notifyDeviceApproval = attachDeviceApprovals(io, access, observe);
  const session = attachSessionChannel(io, access.readUser, observe);

  return {
    ...session,
    notifyDeviceApproval,
    async close(): Promise<void> {
      await io.close();
    },
  };
}
