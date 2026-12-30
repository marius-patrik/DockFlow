/**
 * Sequential idle prefetch scheduler: one chunk per idle period, the
 * next chunk only after the previous load settles and another idle
 * period passes, so warming never competes with interaction or with
 * itself. Heavy chunks wait two extra idle rounds unless `deferHeavy`
 * is off (strategy 'all'). Returns the start function; starting twice
 * is a no-op.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export function createPrefetchScheduler(options: {
  queue: readonly string[];
  load: (id: string) => Promise<unknown> | void;
  scheduleIdle: (callback: () => void) => void;
  isHeavy: (id: string) => boolean;
  deferHeavy: boolean;
}): () => void {
  let started = false;
  let index = 0;
  const next = (): void => {
    const id = options.queue[index++];
    if (!id) return;
    const run = (): void => {
      void Promise.resolve(options.load(id))
        .catch((error) => {
          ignoreCaughtError(
            'prefetch panel module',
            error,
            'a failed prefetch loads on demand instead',
          );
          return undefined;
        })
        .then(() => options.scheduleIdle(next));
    };
    if (options.deferHeavy && options.isHeavy(id)) {
      options.scheduleIdle(() => options.scheduleIdle(run));
    } else {
      run();
    }
  };
  return () => {
    if (started) return;
    started = true;
    options.scheduleIdle(next);
  };
}
