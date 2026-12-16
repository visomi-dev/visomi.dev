import { HttpError } from '@visomi-stack/web-backend-shared/lib/http/http-error';
import type { Observability } from '@visomi-stack/web-backend-shared/lib/observability/lib/observability';
import type { RealtimeOperation } from '@visomi-stack/web-backend-shared/lib/observability/lib/http-operations';

export function realtimeObserver(observability?: Observability) {
  return async function observeRealtime<T>(
    label: RealtimeOperation,
    work: () => Promise<T>,
    accepted: (result: T) => boolean = () => true,
  ): Promise<T> {
    const operation = observability?.beginRealtime(label);

    try {
      const result = await (operation ? operation.run(work) : work());
      const allowed = accepted(result);

      operation?.finish(allowed ? 'success' : 'client_error', allowed ? undefined : 403);

      return result;
    } catch (error) {
      const status = HttpError.is(error) ? error.status : undefined;

      operation?.finish(status && status < 500 ? 'client_error' : 'server_error', status);

      throw error;
    }
  };
}
