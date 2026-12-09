import { createDatabase, type DatabaseResource } from '@visomi-stack/backend-shared/lib/database/database';

let standaloneDatabase: DatabaseResource | undefined;

function closeStandaloneDatabase() {
  return standaloneDatabase?.close();
}

function registerShutdown() {
  process.once(
    'beforeExit',
    () =>
      void closeStandaloneDatabase()?.catch(() => {
        process.exitCode = 1;
      }),
  );
  for (const [signal, exitCode] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const) {
    process.once(signal, () => {
      void closeStandaloneDatabase()?.then(
        () => process.exit(exitCode),
        () => process.exit(1),
      );
    });
  }
}

export function resolveBlogDatabase(locals: App.Locals): DatabaseResource | undefined {
  if (locals.database !== undefined) {
    return locals.database ?? undefined;
  }

  if (!standaloneDatabase && process.env.DATABASE_URL) {
    standaloneDatabase = createDatabase(process.env.DATABASE_URL);
    registerShutdown();
  }

  return standaloneDatabase;
}

export async function readBlog<T>(
  locals: App.Locals,
  query: (database: DatabaseResource['db']) => PromiseLike<T>,
): Promise<{ available: true; value: T } | { available: false }> {
  try {
    const database = resolveBlogDatabase(locals);

    if (database) {
      const value = await query(database.db);

      return { available: true, value };
    }
  } catch {
    // Database configuration and query failures are represented by the same public response.
  }

  return { available: false };
}
