import { clampWindowRect } from './clamp-window-rect';
import type { WindowRect } from './window-types';

/**
 * Rect for showing a scratchpad window: its stored geometry clamped
 * on-screen, or a centred 75% × 75% default (special-workspace style).
 */
export function scratchpadRect(rect: WindowRect | null, viewport: WindowRect): WindowRect {
  if (rect) return clampWindowRect(rect, viewport);
  const width = Math.round(viewport.width * 0.75);
  const height = Math.round(viewport.height * 0.75);
  return {
    x: viewport.x + Math.round((viewport.width - width) / 2),
    y: viewport.y + Math.round((viewport.height - height) / 2),
    width,
    height,
  };
}
