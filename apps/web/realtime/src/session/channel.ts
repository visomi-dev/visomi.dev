import type { Server, Socket } from 'socket.io';

import type { realtimeObserver } from '../observability';

import { reloadSocketSession } from './identity';

export type ReadSessionUser = (serialized: unknown) => Promise<string | null>;

export function attachSessionChannel(
  io: Server,
  readUser: ReadSessionUser,
  observe: ReturnType<typeof realtimeObserver>,
) {
  const sessions = io.of('/session');

  async function identify(socket: Socket) {
    const session = await reloadSocketSession(socket);

    if (!session) {
      return null;
    }

    const userId = await readUser(session.user);

    return userId ? { sessionId: session.id, userId } : null;
  }

  async function isCurrent(socket: Socket): Promise<boolean> {
    const identity = await identify(socket);

    return Boolean(identity && identity.sessionId === socket.data.sessionId && identity.userId === socket.data.userId);
  }

  sessions.use((socket, next) => {
    void observe('realtime.session.subscribe', () => identify(socket), Boolean).then(
      (identity) => {
        if (!identity) {
          next(new Error('session_unavailable'));

          return;
        }

        Object.assign(socket.data, identity);
        next();
      },
      () => next(new Error('session_unavailable')),
    );
  });

  sessions.on('connection', (socket) => {
    void socket.join([`session:${socket.data.sessionId}`, `user:${socket.data.userId}`]);
    let checking = false;

    socket.on('session:check', (ack: unknown) => {
      if (checking || typeof ack !== 'function') {
        return;
      }

      checking = true;
      void observe('realtime.session.check', () => isCurrent(socket), Boolean)
        .catch(() => false)
        .then((current) => {
          checking = false;

          if (socket.connected) {
            ack(current);

            if (!current) {
              socket.disconnect();
            }
          }
        });
    });
  });

  async function notify(room: string): Promise<void> {
    await Promise.all(
      [...(sessions.adapter.rooms.get(room) ?? [])].map(async (id) => {
        const socket = sessions.sockets.get(id);

        if (!socket) {
          return;
        }

        const current = await isCurrent(socket).catch(() => false);

        if (socket.connected) {
          if (current) {
            socket.emit('session:changed');
          } else {
            socket.disconnect();
          }
        }
      }),
    );
  }

  return {
    notifySession: (sessionId: string) => observe('realtime.session.notify', () => notify(`session:${sessionId}`)),
    notifyUser: (userId: string) => observe('realtime.session.notify', () => notify(`user:${userId}`)),
  };
}
