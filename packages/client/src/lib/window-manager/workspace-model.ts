import { type DisplayZoneLayoutId, isDisplayZoneLayoutId } from './display-zones';
import { type LayoutPreset, parseLayoutPresets } from './layout-presets';
import { parseScratchpad, type ScratchpadEntry } from './scratchpad';
import { parseStackingOrder } from './stacking-order';
import { parseWindowRules, type WindowRule } from './window-rules';
import { isTilingLayoutId, type TilingLayoutId, type WindowRect } from './window-types';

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

export function defaultWindowsMeta(): WindowsMeta {
  return {
    workspaces: [{ id: 'ws-1', name: '1', blob: null, pendingPanels: [], tilingLayout: 'grid' }],
    activeWorkspaceId: 'ws-1',
    floatGeometry: {},
    alwaysOnTop: [],
    minimized: [],
    tilingLayout: 'grid',
    rules: [],
    sticky: [],
    showDesktopRestore: [],
    scratchpad: [],
    presets: [],
    displayZones: 'single',
    stackingOrder: [],
  };
}

function isRect(value: unknown): value is WindowRect {
  if (!value || typeof value !== 'object') return false;
  const rect = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every(
    (key) => typeof rect[key] === 'number' && Number.isFinite(rect[key]),
  );
}

/** Parse persisted meta defensively; junk recovers to defaults. */
export function parseWindowsMeta(value: unknown): WindowsMeta {
  const fallback = defaultWindowsMeta();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Record<string, unknown>;
  const workspaces = Array.isArray(raw.workspaces)
    ? raw.workspaces.flatMap((entry): WorkspaceSlot[] => {
        if (!entry || typeof entry !== 'object') return [];
        const slot = entry as Record<string, unknown>;
        if (typeof slot.id !== 'string' || typeof slot.name !== 'string') return [];
        return [
          {
            id: slot.id,
            name: slot.name,
            blob: slot.blob ?? null,
            pendingPanels: Array.isArray(slot.pendingPanels)
              ? slot.pendingPanels.filter((id): id is string => typeof id === 'string')
              : [],
            tilingLayout: isTilingLayoutId(slot.tilingLayout)
              ? slot.tilingLayout
              : isTilingLayoutId(raw.tilingLayout)
                ? raw.tilingLayout
                : 'grid',
          },
        ];
      })
    : [];
  const floatGeometry: Record<string, WindowRect> = {};
  if (raw.floatGeometry && typeof raw.floatGeometry === 'object') {
    for (const [id, rect] of Object.entries(raw.floatGeometry)) {
      if (isRect(rect)) floatGeometry[id] = rect;
    }
  }
  const minimized = Array.isArray(raw.minimized)
    ? raw.minimized.flatMap((entry): MinimizedWindow[] => {
        if (!entry || typeof entry !== 'object') return [];
        const item = entry as Record<string, unknown>;
        if (typeof item.panelId !== 'string') return [];
        return [
          {
            panelId: item.panelId,
            mode: item.mode === 'floating' ? 'floating' : 'tiled',
            rect: isRect(item.rect) ? item.rect : null,
          },
        ];
      })
    : [];
  const slots = workspaces.length > 0 ? workspaces : fallback.workspaces;
  return {
    workspaces: slots,
    activeWorkspaceId: slots.some((slot) => slot.id === raw.activeWorkspaceId)
      ? (raw.activeWorkspaceId as string)
      : (slots[0]?.id ?? fallback.activeWorkspaceId),
    floatGeometry,
    alwaysOnTop: Array.isArray(raw.alwaysOnTop)
      ? raw.alwaysOnTop.filter((id): id is string => typeof id === 'string')
      : [],
    minimized,
    tilingLayout: isTilingLayoutId(raw.tilingLayout) ? raw.tilingLayout : 'grid',
    rules: parseWindowRules(raw.rules),
    sticky: Array.isArray(raw.sticky)
      ? [...new Set(raw.sticky.filter((id): id is string => typeof id === 'string'))]
      : [],
    showDesktopRestore: Array.isArray(raw.showDesktopRestore)
      ? [...new Set(raw.showDesktopRestore.filter((id): id is string => typeof id === 'string'))]
      : [],
    scratchpad: parseScratchpad(raw.scratchpad),
    presets: parseLayoutPresets(raw.presets),
    displayZones: isDisplayZoneLayoutId(raw.displayZones) ? raw.displayZones : 'single',
    stackingOrder: parseStackingOrder(raw.stackingOrder),
  };
}

/** Next free workspace (id + numeric name), desktop-style. */
export function nextWorkspace(meta: WindowsMeta): WorkspaceSlot {
  let n = meta.workspaces.length + 1;
  while (meta.workspaces.some((slot) => slot.id === `ws-${n}`)) n++;
  return {
    id: `ws-${n}`,
    name: String(n),
    blob: null,
    pendingPanels: [],
    tilingLayout: meta.tilingLayout,
  };
}
