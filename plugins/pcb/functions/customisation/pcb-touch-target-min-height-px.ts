import type { PcbPreferences } from './pcb-themes';

/** Minimum touch-target height (px) for panel tab buttons. */
export function pcbTouchTargetMinHeightPx(prefs: PcbPreferences): number {
  const scale = Math.min(2.5, Math.max(1, prefs.touchTargetScale || 1));
  return Math.round(28 * scale);
}
