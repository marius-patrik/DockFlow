/**
 * Desktop window manager: window list, tiling, focus policy/history, window modes, float/snap/stacking. Split from layout.ts.
 */
import { getSettingsValues } from '@/lib/get-settings-values';
import { subscribeSettings } from '@/lib/subscribe-settings';
import { tilingLayoutToApply } from '@/lib/window-manager/tiling-setting';
import type { WindowMode, WindowRect } from '@/lib/window-manager/window-types';
import { applyTilingLayout } from './apply-tiling-layout';
import { windowsMeta } from './set-windows-meta';

// --- desktop window manager -------------------------------------------------
// Tiled and floating windows are peers (.agents/requirements/desktop-tiling.md):
// a window is a Dockview group; mode is grid (tiled), floating, edge
// area, or minimized. Pure geometry lives in packages/client/src/lib/window-manager/.

export interface WindowInfo {
  groupId: string;
  panelIds: string[];
  activePanelId: string | null;
  mode: WindowMode;
  rect: WindowRect | null;
  alwaysOnTop: boolean;
  sticky: boolean;
  scratchpad: boolean;
  /** Floating stacking position (1 = bottom); null when not floating. */
  stacking: { position: number; count: number } | null;
}

export const windowModeListeners = new Set<() => void>();

// Editing general.tilingLayout in Settings re-tiles immediately;
// applyTilingLayout writes the setting back when a command changes
// it. tilingLayoutToApply guards startup (restored layout wins) and
// the write-back loop.
let lastTilingSetting: unknown = getSettingsValues()['general.tilingLayout'];
subscribeSettings(() => {
  const next = getSettingsValues()['general.tilingLayout'];
  const toApply = tilingLayoutToApply(lastTilingSetting, next, windowsMeta.tilingLayout);
  lastTilingSetting = next;
  if (toApply) applyTilingLayout(toApply);
});
