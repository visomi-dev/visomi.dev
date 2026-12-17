import type { Server, Socket } from 'socket.io';
import { z } from 'zod';

import type { realtimeObserver } from '../observability';
import { reloadSocketSession } from '../session/identity';

export type DeviceApprovalAccess = {
  watchExpiration(sessionId: string, requestId: string): Promise<number>;
};

const requestIdSchema = z.uuid();

export function attachDeviceApprovals(
  io: Server,
  access: DeviceApprovalAccess,
  observe: ReturnType<typeof realtimeObserver>,
) {
  async function watchExpiration(socket: Socket, requestId: string): Promise<number> {
    const session = await reloadSocketSession(socket);

    return session ? access.watchExpiration(session.id, requestId) : 0;
  }

  io.use((socket, next) => {
    const requestId = requestIdSchema.safeParse(socket.handshake.auth['requestId']);

    if (!requestId.success) {
      void observe('realtime.devices.subscribe', async () => false, Boolean);
      next(new Error('subscription_unavailable'));

      return;
    }

    void observe(
      'realtime.devices.subscribe',
      () => watchExpiration(socket, requestId.data),
      (expiresAt) => expiresAt > Date.now(),
    ).then(
      (expiresAt) => {
        if (expiresAt <= Date.now()) {
          next(new Error('subscription_unavailable'));

          return;
        }

        socket.data.requestId = requestId.data;
        socket.data.expiresAt = expiresAt;
        next();
      },
      () => next(new Error('subscription_unavailable')),
    );
  });

  io.on('connection', (socket) => {
    void socket.join(socket.data.requestId);
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));

    socket.once('disconnect', () => clearTimeout(expiry));
  });

  async function notify(requestId: string): Promise<void> {
    await Promise.all(
      [...(io.sockets.adapter.rooms.get(requestId) ?? [])].map(async (socketId) => {
        const socket = io.sockets.sockets.get(socketId);

        if (!socket) {
          return;
        }

        try {
          const expiresAt = await watchExpiration(socket, requestId);

          if (expiresAt > Date.now() && socket.connected) {
            socket.emit('device-approval:changed');

            return;
          }
        } catch {
          // A revoked or unavailable session cannot receive the notice.
        }

        socket.disconnect(true);
      }),
    );
  }

  return (requestId: string) => observe('realtime.devices.notify', () => notify(requestId));
}
