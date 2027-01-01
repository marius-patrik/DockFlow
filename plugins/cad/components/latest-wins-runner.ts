import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';

/**
 * Serial latest-wins runner: one job in flight, a newer submission
 * replaces the queued one instead of stacking behind it. CAD save
 * and recompute both run through this — overlapping saves shared one
 * baseUpdatedAt and 409'd against each other, and every click stacked
 * another full-document recompute behind the previous ones.
 */
export interface LatestWinsRunner<T> {
  run(value: T): void;
}

export function createLatestWinsRunner<T>(
  job: (value: T) => Promise<void>,
  onError: (error: unknown) => void,
): LatestWinsRunner<T> {
  let inFlight = false;
  let pending: T | null = null;
  return {
    run(value: T) {
      pending = value;
      if (inFlight) return;
      inFlight = true;
      fireAndForget(
        'latest-wins runner',
        (async () => {
          try {
            while (pending !== null) {
              const current = pending;
              pending = null;
              await job(current);
            }
          } catch (error) {
            onError(error);
          } finally {
            inFlight = false;
          }
        })(),
      );
    },
  };
}
