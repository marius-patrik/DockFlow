import type { MusicQueueState, QueueTiming } from '@dockflow/lib/music-queue';
import { queueDurationMs } from '@dockflow/lib/queue-duration-ms';
import { queueItemOrigin } from '@dockflow/lib/queue-item-origin';

export function queueTiming(
  state: MusicQueueState,
  positionMs = 0,
  nowMs = Date.now(),
): QueueTiming {
  const totalMs = queueDurationMs(state.items);
  const upcoming = state.items.slice(state.currentIndex + 1);
  const current = state.currentIndex >= 0 ? state.items[state.currentIndex] : undefined;
  const currentRemaining =
    current?.durationMs != null ? Math.max(0, current.durationMs - Math.max(0, positionMs)) : 0;
  const remainingMs = currentRemaining + queueDurationMs(upcoming);
  const queuedAhead = upcoming.filter((i) => queueItemOrigin(i) === 'queued').length;
  const contextAhead = upcoming.filter((i) => queueItemOrigin(i) === 'context').length;
  const unknownDurationCount = [current, ...upcoming].filter(
    (i) => i != null && i.durationMs == null,
  ).length;
  const endsAtMs =
    state.repeat === 'off' && (current != null || upcoming.length > 0) ? nowMs + remainingMs : null;
  return {
    totalMs,
    remainingMs,
    remainingCount: upcoming.length,
    queuedAhead,
    contextAhead,
    unknownDurationCount,
    endsAtMs,
    resumesContextLabel: queuedAhead > 0 && contextAhead > 0 ? state.contextLabel : '',
  };
}
