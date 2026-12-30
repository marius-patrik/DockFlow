import type { WindowMode, WindowRect } from './window-types';
import type { MinimapWindow } from './workspace-minimap';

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
