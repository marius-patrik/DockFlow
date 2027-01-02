/**
 * Floating-panel minimum clamp (#1842): Dockview's floating overlay
 * resizes against its own hardcoded 20px floor and never reads the
 * group's constraints, so a floating panel restored (or set) below
 * `--panel-min-width`/`--panel-min-height` stays a narrow strip even
 * though the same tokens bound every grid sash. The overlay's CSS
 * minimum (index.css `.dv-resize-container`) clamps the rendered and
 * serialized size; this decides the explicit size correction applied
 * through the group api when a floating group is found below the
 * minima, so the api geometry agrees instead of only the used size.
 * Returns null when no correction is needed: non-floating locations
 * are bounded by their constraints/edge axis, a size at or above the
 * minima is left alone, and an unlaid-out (0) box is not evidence of
 * a strip.
 */

import type { PanelConstraints, PanelLocation } from '@/lib/layout/panel-constraints';

export interface PanelSize {
  width: number;
  height: number;
}

export function floatingPanelMinClamp(
  location: PanelLocation,
  size: PanelSize | undefined,
  constraints: PanelConstraints,
): PanelSize | null {
  if (location.type !== 'floating' || !size) return null;
  if (size.width <= 0 || size.height <= 0) return null;
  const width = Math.max(size.width, constraints.minimumWidth);
  const height = Math.max(size.height, constraints.minimumHeight);
  if (width === size.width && height === size.height) return null;
  return { width, height };
}
