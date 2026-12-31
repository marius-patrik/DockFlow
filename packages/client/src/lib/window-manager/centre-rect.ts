import { clampWindowRect } from './clamp-window-rect';
import type { WindowRect } from './window-types';

/** Same size, centred in the area (clamped on-screen). */
export function centreRect(rect: WindowRect, area: WindowRect): WindowRect {
  return clampWindowRect(
    {
      ...rect,
      x: area.x + Math.round((area.width - rect.width) / 2),
      y: area.y + Math.round((area.height - rect.height) / 2),
    },
    area,
  );
}
