import { useState } from 'react';
import { nextRenderCount, RENDER_CHUNK } from '@/lib/perf/next-render-count';

/**
 * Chunked mounting for variable-height long lists (UX §10): only the
 * first chunk mounts, each "show more" appends exactly one chunk
 * below the viewport, so the scroll anchor never moves and mounting
 * cost spreads across user intent instead of one jank burst. The
 * count resets when `resetKey` changes (a new folder/query), never
 * when the total merely grows.
 */
export function useChunkedCount(
  total: number,
  resetKey: string,
  chunk = RENDER_CHUNK * 2,
): { count: number; remaining: number; showMore: () => void } {
  const [state, setState] = useState({ key: resetKey, count: chunk });
  const count = state.key === resetKey ? Math.min(state.count, total) : Math.min(chunk, total);
  return {
    count,
    remaining: Math.max(0, total - count),
    showMore: () =>
      setState((current) => ({
        key: resetKey,
        count: nextRenderCount(current.key === resetKey ? current.count : chunk, total, chunk),
      })),
  };
}
