import type { DisplayZoneLayoutId } from './display-zones';
import { type LayoutPreset } from './layout-presets';
import { type ScratchpadEntry } from './scratchpad';
import { type WindowRule } from './window-rules';
import { type TilingLayoutId, type WindowRect } from './window-types';

/** Persisted window-manager meta (layout blob `windows` field). */
export interface WorkspaceSlot {
  id: string;
  name: string;
  /** Serialised layout blob for this workspace; null = never visited. */
  blob: unknown;
  /** Panels moved here from another workspace, opened on arrival. */
  pendingPanels: string[];
  /** This workspace's remembered tiling layout (slice 2). */
  tilingLayout: TilingLayoutId;
}

export interface MinimizedWindow {
  panelId: string;
  mode: 'tiled' | 'floating';
  rect: WindowRect | null;
}

export interface WindowsMeta {
  workspaces: WorkspaceSlot[];
  activeWorkspaceId: string;
  floatGeometry: Record<string, WindowRect>;
  alwaysOnTop: string[];
  minimized: MinimizedWindow[];
  /** Active workspace's tiling layout (mirror of its slot). */
  tilingLayout: TilingLayoutId;
  /** Window rules: how panels open (floating/tiled/workspace). */
  rules: WindowRule[];
  /** Sticky panels: follow across workspaces (slice 5). */
  sticky: string[];
  /** Panels show-desktop minimized, to restore on next toggle. */
  showDesktopRestore: string[];
  /** Scratchpad / special workspace entries (slice 6). */
  scratchpad: ScratchpadEntry[];
  /** Named layout presets (slice 7). */
  presets: LayoutPreset[];
  /** Virtual display zones inside the viewport (slice 8). */
  displayZones: DisplayZoneLayoutId;
  /** Floating-window stacking order, bottom -> top (slice 11). */
  stackingOrder: string[];
}
