/**
 * Desktop window manager: window list, tiling, focus policy/history, window modes, float/snap/stacking. Split from layout.ts.
 */
import { getSettingsValues } from '@/lib/get-settings-values';
import { subscribeSettings } from '@/lib/subscribe-settings';
import { tilingLayoutToApply } from '@/lib/window-manager/tiling-setting';
import {
  interpretWindowModeKey,
  nextWindowModeState,
  type WindowModeKind,
  type WindowModeState,
} from '@/lib/window-manager/window-mode';
import {
  type Direction,
  type SnapZone,
  TILING_LAYOUTS,
  type TilingLayoutId,
  type WindowMode,
  type WindowRect,
} from '@/lib/window-manager/window-types';
import { useAppStore } from '@/store/app-store';
import {
  api,
  type DockGroup,
  focusHistory,
  setFocusHistory,
  setNavigatingFocusHistory,
  setStrictClearedPanelId,
  setStrictFocusCleared,
  setWindowsMeta,
  strictFocusCleared,
  windowsMeta,
} from './core';
import { activatePanelById, floatGeometry, floatGroup } from './panels';
import { saveLayout, schedulePersist, syncStore } from './sync';

// --- desktop window manager -------------------------------------------------
// Tiled and floating windows are peers (.agents/plans/desktop-tiling.md):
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
