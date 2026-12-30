import type { PanelId } from '@/lib/layout/panel-ids';
import { PANEL_PREFETCH, prefetchedPanels } from './panel-registry';

/** Hover/focus intent prefetch: load one panel chunk right now.
 * Resolves when the chunk settles so idle warming can stay sequential. */
export function prefetchPanel(id: string): Promise<void> {
  const loader = PANEL_PREFETCH[id as PanelId];
  if (!loader || prefetchedPanels.has(id as PanelId)) return Promise.resolve();
  prefetchedPanels.add(id as PanelId);
  return loader()
    .then(() => undefined)
    .catch(() => {
      prefetchedPanels.delete(id as PanelId);
    });
}
