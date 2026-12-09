import type { DatabaseResource } from '@visomi-stack/backend-shared/lib/database/database';

declare global {
  namespace App {
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Astro interface merge.
    interface Locals {
      // The gateway passes null when it has no database. Undefined means standalone.
      database?: DatabaseResource | null;
    }
  }
}
