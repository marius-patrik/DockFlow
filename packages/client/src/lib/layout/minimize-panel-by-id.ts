import { animateWindowMinimize } from '@/lib/window-minimize/animate-window-minimize';
import { groupRect } from './group-rect';
import { rememberFloatGeometry } from './remember-float-geometry';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';
import { windowMinimizeAnimations } from './workspaces';
import { floatingElementForPanel } from './workspaces-floating-element-for-panel';
import { windowMinimizeMotion } from './workspaces-window-minimize-motion';

/**
 * Minimize: float (if tiled), play the minimize effect into the
 * pinned icon, then hide; restore returns mode+geometry with the
 * effect in reverse. State changes immediately; only the element
 * hide/show waits for the animation (.agents/requirements/styling-minimize-effect.md).
 */
export function minimizePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const mode = panel.api.location.type === 'floating' ? 'floating' : 'tiled';
  const rect = groupRect(panel.group);
  if (mode === 'tiled') toggleFloatPanelById(id);
  rememberFloatGeometry(id);
  const element = floatingElementForPanel(id);
  setWindowsMeta({
    ...windowsMeta,
    minimized: [
      ...windowsMeta.minimized.filter((entry) => entry.panelId !== id),
      { panelId: id, mode, rect },
    ],
  });
  syncStore();
  saveLayout();
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (!element) return true;
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'minimize',
    ...windowMinimizeMotion(),
    onDone: () => {
      windowMinimizeAnimations.delete(id);
      // A restore during the animation owns the element now.
      if (windowsMeta.minimized.some((entry) => entry.panelId === id)) {
        element.style.display = 'none';
      }
    },
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}
