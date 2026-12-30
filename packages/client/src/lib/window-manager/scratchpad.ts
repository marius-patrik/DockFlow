import type { WindowRect } from './window-types';

/**
 * Scratchpad / special workspace (slice 6): windows sent here hide
 * away and toggle back as centred floating peers over any workspace
 * (i3/Hyprland special-workspace semantics). Pure functions; runtime
 * wiring lives in packages/client/src/lib/layout.ts. Entries persist in windows meta.
 */

export interface ScratchpadEntry {
  panelId: string;
  /** Geometry to restore when shown; null = default centred size. */
  rect: WindowRect | null;
  /** Currently shown over the active workspace. */
  shown: boolean;
}

export interface ScratchpadTogglePlan {
  /** Panel to show now (null when hiding or empty). */
  show: string | null;
  /** Panels to hide now (empty when showing). */
  hide: string[];
  /** Entries to persist after this toggle. */
  entries: ScratchpadEntry[];
}
