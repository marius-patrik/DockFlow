import { toggleStickyPanel } from '@/lib/window-manager/toggle-sticky-panel';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

/** Toggle sticky: the panel follows across workspaces. */
export function toggleStickyPanelById(id: string): boolean {
  const sticky = toggleStickyPanel(windowsMeta.sticky, id);
  setWindowsMeta({ ...windowsMeta, sticky });
  saveLayout();
  return sticky.includes(id);
}
