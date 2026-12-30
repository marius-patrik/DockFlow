import { animateWindowMinimize } from '@/lib/window-minimize/animate-window-minimize';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';
import { windowMinimizeAnimations } from './workspaces';
import { floatingElementForPanel } from './workspaces-floating-element-for-panel';
import { openPanelByWindowId } from './workspaces-open-panel-by-window-id';
import { windowMinimizeMotion } from './workspaces-window-minimize-motion';

export function restoreMinimizedPanel(id: string): boolean {
  const entry = windowsMeta.minimized.find((item) => item.panelId === id);
  if (!entry) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
  });
  const panel = api?.getPanel(id);
  if (!panel) {
    openPanelByWindowId(id);
    return true;
  }
  const element = floatingElementForPanel(id);
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (element) element.style.display = '';
  panel.api.setActive();
  raiseFloatingWindow(id);
  syncStore();
  saveLayout();
  const finishRestore = () => {
    windowMinimizeAnimations.delete(id);
    // A minimize during the animation owns the element now.
    if (windowsMeta.minimized.some((item) => item.panelId === id)) return;
    if (entry.mode === 'tiled' && panel.api.location.type === 'floating') {
      toggleFloatPanelById(id);
      syncStore();
      saveLayout();
    }
  };
  if (!element) {
    finishRestore();
    return true;
  }
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'restore',
    ...windowMinimizeMotion(),
    onDone: finishRestore,
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}
