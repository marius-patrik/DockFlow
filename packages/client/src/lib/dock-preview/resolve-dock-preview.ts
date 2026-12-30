import { isPinnedActivityBarSide } from '@/lib/is-pinned-activity-bar-side';
import { isPinnedDockAlign } from '@/lib/is-pinned-dock-align';
import { isPinnedDockPosition } from '@/lib/is-pinned-dock-position';
import { normalizePinnedPlacement } from '@/lib/normalize-pinned-placement';
import type { DockPreviewInput, DockPreviewModel } from './dock-preview-types';

/** Canonical shared icon-token sizes (.agents/notes/plans/icon-size-tokens.md). */
function iconPxForButton(buttonPx: number): number {
  if (buttonPx <= 28) return 14;
  if (buttonPx <= 36) return 16;
  return 20;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/**
 * Resolve the miniature dock/rail preview model from a raw settings
 * snapshot. Defaults and clamps mirror the live surfaces
 * (`useDockSettings` in PinnedApps): dock size 16–128 (44), offset
 * 0–64 (4), magnification scale 1–2.5 (1.55), magnification /
 * running indicator / settings button on unless explicitly false,
 * labels / auto-hide / start button off unless explicitly true.
 */
export function resolveDockPreview(input: DockPreviewInput): DockPreviewModel {
  const placement = normalizePinnedPlacement(input.placement);
  const scale = clampNumber(input.scale, 0.6, 0.2, 1.5);
  const dockPosition = isPinnedDockPosition(input.dockPosition) ? input.dockPosition : 'bottom';
  const dockAlign = isPinnedDockAlign(input.dockAlign) ? input.dockAlign : 'center';
  const dockOffset = clampNumber(input.dockOffset, 4, 0, 64);
  const dockSize = clampNumber(input.dockSize, 44, 16, 128);
  const magnificationScale =
    input.dockMagnification === false ? 1 : clampNumber(input.dockMagnificationScale, 1.55, 1, 2.5);
  const activityBarSide = isPinnedActivityBarSide(input.activityBarSide)
    ? input.activityBarSide
    : 'left';
  const activityBarAlign = isPinnedDockAlign(input.activityBarAlign)
    ? input.activityBarAlign
    : 'start';

  const base = {
    placement,
    dockPosition,
    dockOffset,
    dockSize,
    activityBarSide,
    magnificationScale,
    autoHide: input.dockAutoHide === true,
  };

  if (placement === 'hidden') {
    return {
      ...base,
      orientation: 'none',
      edge: null,
      align: dockAlign,
      offsetPx: 0,
      buttonPx: 0,
      iconPx: 0,
      showLabels: false,
      showIndicator: false,
      showSettings: false,
      showStartButton: false,
      magnificationScale: 1,
      autoHide: false,
    };
  }

  if (placement === 'dock-floating') {
    const buttonPx = Math.round(Math.min(56, Math.max(14, dockSize * scale)));
    return {
      ...base,
      orientation: dockPosition === 'bottom' || dockPosition === 'top' ? 'horizontal' : 'vertical',
      edge: dockPosition,
      align: dockAlign,
      offsetPx: Math.round(dockOffset * scale),
      buttonPx,
      iconPx: iconPxForButton(buttonPx),
      showLabels: input.dockShowLabels === true,
      showIndicator: input.dockRunningIndicator !== false,
      showSettings: input.dockShowSettings !== false,
      showStartButton: false,
    };
  }

  if (placement === 'activity-bar') {
    const buttonPx = Math.round(40 * scale);
    return {
      ...base,
      orientation: 'vertical',
      edge: activityBarSide,
      align: 'start',
      offsetPx: 0,
      buttonPx,
      iconPx: iconPxForButton(buttonPx),
      showLabels: false,
      showIndicator: false,
      showSettings: true,
      showStartButton: false,
      magnificationScale: 1,
      autoHide: false,
    };
  }

  if (placement === 'activity-bar-top' || placement === 'activity-bar-bottom') {
    const buttonPx = Math.round(35 * scale);
    return {
      ...base,
      orientation: 'horizontal',
      edge: placement === 'activity-bar-top' ? 'top' : 'bottom',
      align: activityBarAlign,
      offsetPx: 0,
      buttonPx,
      iconPx: iconPxForButton(buttonPx),
      showLabels: input.activityBarLabels === true,
      showIndicator: false,
      showSettings: true,
      showStartButton: input.activityBarStartButton === true,
      magnificationScale: 1,
      autoHide: false,
    };
  }

  // Sidebar: pinned rows inside a sidebar strip.
  const buttonPx = Math.round(32 * scale);
  return {
    ...base,
    orientation: 'vertical',
    edge: 'left',
    align: 'start',
    offsetPx: 0,
    buttonPx,
    iconPx: iconPxForButton(buttonPx),
    showLabels: true,
    showIndicator: false,
    showSettings: false,
    showStartButton: false,
    magnificationScale: 1,
    autoHide: false,
  };
}
