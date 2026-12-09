import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createDatabase } from '@visomi-stack/backend-shared/lib/database/database';

vi.mock('@visomi-stack/backend-shared/lib/database/database', () => ({ createDatabase: vi.fn() }));

const database = { db: {}, pool: {}, close: vi.fn().mockResolvedValue(undefined) } as unknown as ReturnType<
  typeof createDatabase
>;

beforeEach(() => {
  vi.resetModules();
  vi.mocked(createDatabase).mockReset().mockReturnValue(database);
  vi.stubEnv('DATABASE_URL', 'postgresql://synthetic@localhost/synthetic');
  vi.spyOn(process, 'once').mockReturnValue(process);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('reuses the gateway resource and never falls back to a standalone pool for embedded requests', async () => {
  const { resolveBlogDatabase } = await import('./blog-database');

  expect(resolveBlogDatabase({ database })).toBe(database);
  expect(resolveBlogDatabase({ database: null })).toBeUndefined();
  expect(createDatabase).not.toHaveBeenCalled();
  expect(process.once).not.toHaveBeenCalled();
});

it('creates one standalone pool lazily and registers its shutdown', async () => {
  const { resolveBlogDatabase } = await import('./blog-database');

  expect(createDatabase).not.toHaveBeenCalled();
  expect(resolveBlogDatabase({})).toBe(database);
  expect(resolveBlogDatabase({})).toBe(database);
  expect(createDatabase).toHaveBeenCalledOnce();
  expect(process.once).toHaveBeenCalledWith('SIGINT', expect.any(Function));
  expect(process.once).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
  const beforeExit = vi.mocked(process.once).mock.calls.find(([event]) => event === 'beforeExit')?.[1];

  beforeExit?.(0);

  expect(database.close).toHaveBeenCalledOnce();
});

it('represents missing and unavailable databases without leaking connection errors', async () => {
  const { readBlog } = await import('./blog-database');
  const query = vi.fn().mockRejectedValue(new Error('synthetic database failure'));

  vi.stubEnv('DATABASE_URL', '');

  const missing = await readBlog({}, query);

  expect(missing).toEqual({ available: false });
  expect(query).not.toHaveBeenCalled();
  const unavailable = await readBlog({ database }, query);

  expect(unavailable).toEqual({ available: false });
});
