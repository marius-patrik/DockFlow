import { getSettingsValues } from '@/lib/get-settings-values';
import { clampAutoRaiseDelayMs } from '@/lib/window-manager/clamp-auto-raise-delay-ms';
import { decideHoverFocus } from '@/lib/window-manager/decide-hover-focus';
import { useAppStore } from '@/store/app-store';
import { activatePanelById } from './activate-panel-by-id';
import { listWindows } from './list-windows';
import { raiseFloatingWindow } from './raise-floating-window';
import { api } from './set-api';
import { setStrictClearedPanelId } from './set-strict-cleared-panel-id';
import { setStrictFocusCleared, strictFocusCleared } from './set-strict-focus-cleared';
import { windowFocusMode } from './window-focus-mode';

// --- Focus policy + history (slice 9) -----------------------------------
let hoverFocusInstalled = false;

let autoRaiseTimer: ReturnType<typeof setTimeout> | null = null;

let lastHoveredPanelId: string | null = null;

function hoveredWindowPanelId(x: number, y: number): string | null {
  const candidates = listWindows().filter(
    (entry) =>
      entry.mode !== 'minimized' &&
      entry.rect &&
      x >= entry.rect.x &&
      x < entry.rect.x + entry.rect.width &&
      y >= entry.rect.y &&
      y < entry.rect.y + entry.rect.height,
  );
  // Floating peers sit above tiled: prefer floating, then smallest area.
  candidates.sort((a, b) => {
    const rank = (entry: (typeof candidates)[number]) => (entry.mode === 'floating' ? 0 : 1);
    const area = (entry: (typeof candidates)[number]) =>
      entry.rect ? entry.rect.width * entry.rect.height : Number.MAX_SAFE_INTEGER;
    return rank(a) - rank(b) || area(a) - area(b);
  });
  return candidates[0]?.activePanelId ?? null;
}

export function installHoverFocus() {
  if (hoverFocusInstalled || typeof document === 'undefined') return;
  hoverFocusInstalled = true;
  document.addEventListener(
    'pointermove',
    (event) => {
      const mode = windowFocusMode();
      if (mode === 'click') return;
      const hovered = hoveredWindowPanelId(event.clientX, event.clientY);
      if (hovered === lastHoveredPanelId && hovered !== null) return;
      lastHoveredPanelId = hovered;
      if (autoRaiseTimer) clearTimeout(autoRaiseTimer);
      const decision = decideHoverFocus({
        mode,
        hoveredPanelId: hovered,
        activePanelId: strictFocusCleared ? null : (api?.activePanel?.id ?? null),
        dragging: event.buttons !== 0,
      });
      if (decision.action === 'focus') {
        setStrictFocusCleared(false);
        activatePanelById(decision.panelId);
        const delay = clampAutoRaiseDelayMs(getSettingsValues()['general.windowAutoRaiseDelayMs']);
        autoRaiseTimer = setTimeout(() => {
          if (lastHoveredPanelId === decision.panelId) raiseFloatingWindow(decision.panelId);
        }, delay);
      } else if (decision.action === 'clear') {
        setStrictFocusCleared(true);
        setStrictClearedPanelId(api?.activePanel?.id ?? null);
        useAppStore.getState().setActivePanelId(null);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
    },
    { passive: true },
  );
}
