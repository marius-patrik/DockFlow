import type { WindowMode, WindowRect } from './window-types';

/**
 * Overview mini-map extraction (.agents/requirements/desktop-tiling.md slice 2):
 * turn a persisted Dockview layout (a workspace slot's blob `layout`)
 * into normalised window rects (0..1 of the workspace area) so the
 * overview can draw a live thumbnail per workspace without mounting
 * it. Grid leaves split proportionally by their serialised `size`
 * along the branch orientation (alternating per level, Dockview's
 * model); floating groups use their anchored position against the
 * grid's saved width/height. Defensive: junk yields [].
 */
export interface MinimapWindow {
  panelIds: string[];
  mode: Extract<WindowMode, 'tiled' | 'floating' | 'edge'>;
  /** Normalised rect, 0..1 within the workspace area. */
  rect: WindowRect;
}

type Node = {
  type?: unknown;
  data?: unknown;
  size?: unknown;
  visible?: unknown;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function viewsOf(data: unknown): string[] {
  if (!isObject(data) || !Array.isArray(data.views)) return [];
  return data.views.filter((id): id is string => typeof id === 'string');
}

function walkGrid(
  node: unknown,
  rect: WindowRect,
  horizontal: boolean,
  out: MinimapWindow[],
): void {
  if (!isObject(node)) return;
  const current = node as Node;
  if (current.visible === false) return;
  if (Array.isArray(current.data)) {
    const children = current.data.filter(isObject) as Node[];
    const visible = children.filter((child) => child.visible !== false);
    if (visible.length === 0) return;
    const sizes = visible.map((child) =>
      typeof child.size === 'number' && child.size > 0 ? child.size : 1,
    );
    const total = sizes.reduce((sum, size) => sum + size, 0);
    let offset = 0;
    visible.forEach((child, index) => {
      const share = (sizes[index] ?? 1) / total;
      const childRect = horizontal
        ? {
            x: rect.x + offset * rect.width,
            y: rect.y,
            width: share * rect.width,
            height: rect.height,
          }
        : {
            x: rect.x,
            y: rect.y + offset * rect.height,
            width: rect.width,
            height: share * rect.height,
          };
      offset += share;
      walkGrid(child, childRect, !horizontal, out);
    });
    return;
  }
  const panelIds = viewsOf(current.data);
  if (panelIds.length > 0) out.push({ panelIds, mode: 'tiled', rect });
}

function anchoredRect(position: unknown, areaWidth: number, areaHeight: number): WindowRect | null {
  if (!isObject(position)) return null;
  const num = (key: string) =>
    typeof position[key] === 'number' && Number.isFinite(position[key])
      ? (position[key] as number)
      : null;
  const width = num('width');
  const height = num('height');
  if (!width || !height || areaWidth <= 0 || areaHeight <= 0) return null;
  const left = num('left');
  const right = num('right');
  const top = num('top');
  const bottom = num('bottom');
  const x = left ?? (right !== null ? areaWidth - right - width : 0);
  const y = top ?? (bottom !== null ? areaHeight - bottom - height : 0);
  const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
  return {
    x: clamp01(x / areaWidth),
    y: clamp01(y / areaHeight),
    width: clamp01(width / areaWidth),
    height: clamp01(height / areaHeight),
  };
}

/** Normalised windows for a serialised Dockview layout, or []. */
export function workspaceMinimap(layout: unknown): MinimapWindow[] {
  if (!isObject(layout)) return [];
  const out: MinimapWindow[] = [];
  const grid = isObject(layout.grid) ? layout.grid : null;
  const areaWidth = grid && typeof grid.width === 'number' && grid.width > 0 ? grid.width : 1280;
  const areaHeight = grid && typeof grid.height === 'number' && grid.height > 0 ? grid.height : 800;
  if (grid) {
    walkGrid(grid.root, { x: 0, y: 0, width: 1, height: 1 }, grid.orientation !== 'VERTICAL', out);
  }
  if (Array.isArray(layout.floatingGroups)) {
    for (const group of layout.floatingGroups) {
      if (!isObject(group)) continue;
      const panelIds = viewsOf(group.data);
      const rect = anchoredRect(group.position, areaWidth, areaHeight);
      if (panelIds.length > 0 && rect) out.push({ panelIds, mode: 'floating', rect });
    }
  }
  if (isObject(layout.edgeGroups)) {
    for (const [side, entry] of Object.entries(layout.edgeGroups)) {
      if (!isObject(entry) || !isObject(entry.group)) continue;
      const panelIds = viewsOf(entry.group);
      if (panelIds.length === 0) continue;
      const rect: WindowRect =
        side === 'left'
          ? { x: 0, y: 0, width: 0.18, height: 1 }
          : side === 'right'
            ? { x: 0.82, y: 0, width: 0.18, height: 1 }
            : side === 'top'
              ? { x: 0, y: 0, width: 1, height: 0.18 }
              : { x: 0, y: 0.82, width: 1, height: 0.18 };
      out.push({ panelIds, mode: 'edge', rect });
    }
  }
  return out;
}

/** Normalise live window rects (viewport coords) for the mini-map. */
export function liveMinimap(
  windows: Array<{ panelIds: string[]; mode: WindowMode; rect: WindowRect | null }>,
  area: WindowRect,
): MinimapWindow[] {
  if (area.width <= 0 || area.height <= 0) return [];
  return windows.flatMap((entry): MinimapWindow[] => {
    if (!entry.rect || entry.mode === 'minimized') return [];
    return [
      {
        panelIds: entry.panelIds,
        mode: entry.mode,
        rect: {
          x: (entry.rect.x - area.x) / area.width,
          y: (entry.rect.y - area.y) / area.height,
          width: entry.rect.width / area.width,
          height: entry.rect.height / area.height,
        },
      },
    ];
  });
}
