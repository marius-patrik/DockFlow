import { createPrefetchScheduler } from '@/lib/create-prefetch-scheduler';
import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-ids';
import { HEAVY_PANELS, type PrefetchStrategy, panelIdsForPrefetch } from '@/lib/prefetch-policy';
import { prefetchPanel } from './prefetch-panel';

let prefetchStarted = false;

export function prefetchPanelsOnIdle(
  strategy: PrefetchStrategy = 'all',
  pinned: string[] = [],
  recents: string[] = [],
): void {
  if (prefetchStarted || typeof window === 'undefined') return;
  prefetchStarted = true;
  const queue = panelIdsForPrefetch(strategy, pinned, recents, PANEL_IDS) as PanelId[];
  if (queue.length === 0) return;
  const idle =
    'requestIdleCallback' in window
      ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 10000 })
      : (cb: () => void) => window.setTimeout(cb, 1500);
  // Latency first: never compete with initial interaction; start late,
  // one chunk per idle period, sequential — the next chunk waits for
  // the previous load to settle plus another idle period.
  const start = createPrefetchScheduler({
    queue,
    load: (id) => prefetchPanel(id),
    scheduleIdle: idle,
    isHeavy: (id) => HEAVY_PANELS.has(id),
    deferHeavy: strategy !== 'all',
  });
  window.setTimeout(start, 1500);
}
