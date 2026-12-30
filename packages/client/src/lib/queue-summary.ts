import type { MusicQueueSummary } from '@dockflow/plugin-music/functions/music-queue-depth';
import type { MusicQueueState } from './music-queue';
import { nextQueueIndex } from './music-queue-next-queue-index';
import { returnToContextIndex } from './return-to-context-index';

export function queueSummary(state: MusicQueueState): MusicQueueSummary {
  const after = state.items.slice(state.currentIndex + 1);
  const nextIndex = nextQueueIndex(state, { auto: true });
  const nextItem = nextIndex >= 0 ? state.items[nextIndex] : undefined;
  return {
    contextKind: state.contextKind ?? 'other',
    contextLabel: state.contextLabel,
    total: state.items.length,
    contextCount: state.items.filter((item) => item.origin !== 'queued').length,
    queuedCount: state.items.filter((item) => item.origin === 'queued').length,
    upNextCount: after.length,
    queuedUpNextCount: after.filter((item) => item.origin === 'queued').length,
    resumesContextAt: returnToContextIndex(state),
    nextSource:
      nextIndex < 0
        ? 'none'
        : nextIndex === state.currentIndex && state.repeat === 'one'
          ? 'repeat-one'
          : nextItem?.origin === 'queued'
            ? 'queued'
            : 'context',
    nextIndex,
  };
}
