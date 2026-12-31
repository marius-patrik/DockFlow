import { displayZoneRects } from '@/lib/window-manager/display-zone-rects';
import type { WindowRect } from '@/lib/window-manager/window-types';
import { windowsMeta } from './set-windows-meta';
import { viewportRect } from './viewport-rect';
import { windowGap } from './window-gap';

/** Current zone rects in viewport coords. */
export function currentDisplayZoneRects(): WindowRect[] {
  return displayZoneRects(windowsMeta.displayZones, viewportRect(), windowGap());
}
