import { defaultWindowsMeta } from './default-windows-meta';
import { isDisplayZoneLayoutId } from './is-display-zone-layout-id';
import { parseLayoutPresets } from './parse-layout-presets';
import { parseScratchpad } from './parse-scratchpad';
import { parseStackingOrder } from './parse-stacking-order';
import { parseWindowRules } from './parse-window-rules';
import { isTilingLayoutId, type WindowRect } from './window-types';
import type { MinimizedWindow, WindowsMeta, WorkspaceSlot } from './workspace-model';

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
