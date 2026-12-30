import { clampWindowRect } from '@/lib/window-manager/clamp-window-rect';
import { applyStackingOrder } from './apply-stacking-order';
import { floatingGroups } from './floating-groups';
import { groupRect } from './group-rect';
import { saveLayout } from './save-layout';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/**
 * Off-screen recovery (UX §11): when the viewport shrinks (display
 * unplugged, window resized, foldable unfolded the other way), any
 * floating window stranded outside it clamps back fully inside and
 * its persisted geometry follows. Visible windows are untouched, so
 * per-display geometry survives a resize that still fits them.
 * Returns how many windows moved.
 */
export function recoverFloatingWindows(): number {
  const area = viewportRect();
  let moved = 0;
  for (const group of floatingGroups()) {
    const rect = groupRect(group);
    if (!rect) continue;
    const clamped = clampWindowRect(rect, area);
    if (
      clamped.x !== rect.x ||
      clamped.y !== rect.y ||
      clamped.width !== rect.width ||
      clamped.height !== rect.height
    ) {
      placeFloatingGroup(group, clamped);
      moved += 1;
    }
  }
  if (moved > 0) {
    applyStackingOrder();
    syncStore();
    saveLayout();
  }
  return moved;
}
