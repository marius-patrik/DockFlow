import type { WheelAction } from './customisation';
import { panView } from './pan-view';
import type { WheelInput } from './schematic-canvas';
import { finite } from './schematic-canvas-finite';
import { zoomAtPoint } from './schematic-canvas-zoom-at-point';
import type { SchematicView } from './schematic-editor';

/**
 * Wheel handling: ctrl/meta wheel (trackpad pinch) always zooms to the
 * cursor; a plain wheel follows the wheel-action preference — zoom to
 * cursor, or scroll-pan (shift swaps axes for horizontal scrolling).
 */
export function wheelView(
  view: SchematicView,
  input: WheelInput,
  action: WheelAction,
  shiftKey = false,
): SchematicView {
  const unit =
    input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? Math.max(1, input.viewport.height) : 1;
  const deltaX = finite(input.deltaX) * unit;
  const deltaY = finite(input.deltaY) * unit;
  if (input.ctrlKey || input.metaKey || action === 'zoom') {
    const delta = deltaY !== 0 ? deltaY : deltaX;
    // Exponential so trackpad micro-deltas and notched wheels both feel
    // proportional; one 100px notch ≈ ×1.22.
    return zoomAtPoint(view, input.anchorPx, Math.exp(-delta * 0.002));
  }
  return shiftKey && deltaX === 0 ? panView(view, -deltaY, 0) : panView(view, -deltaX, -deltaY);
}
