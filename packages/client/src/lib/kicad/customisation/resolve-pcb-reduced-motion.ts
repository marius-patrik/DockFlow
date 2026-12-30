import type { PcbPreferences } from './pcb-themes';

/** Reduced-motion preference resolved against the OS setting. */
export function resolvePcbReducedMotion(prefs: PcbPreferences, systemReduced: boolean): boolean {
  if (prefs.reducedMotion === 'reduce') return true;
  if (prefs.reducedMotion === 'full') return false;
  return systemReduced;
}
