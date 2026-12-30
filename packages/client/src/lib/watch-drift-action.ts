/** How a guest player corrects drift against the room clock:
 * ignore sub-perceptual drift, nudge playback rate for small
 * drift, hard-seek when far out. */
export function watchDriftAction(driftSec: number): 'none' | 'nudge' | 'seek' {
  const abs = Math.abs(driftSec);
  if (abs < 0.35) return 'none';
  if (abs <= 2) return 'nudge';
  return 'seek';
}
