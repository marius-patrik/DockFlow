import type { MusicMotionPref } from '@dockflow/lib/music-accessibility';

// --- Reduced motion ------------------------------------------------------

export function reducedMotionDecision(
  pref: MusicMotionPref,
  systemReduced: boolean,
): { reduced: boolean; fpsCap: number } {
  const reduced = pref === 'reduced' ? true : pref === 'full' ? false : systemReduced;
  return { reduced, fpsCap: reduced ? 12 : 0 };
}
