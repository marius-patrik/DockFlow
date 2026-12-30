import type { AbLoop } from '@dockflow/plugin-music/functions/music-playback';

/** Seconds to jump back to, or null when playback should continue. */
export function abLoopJump(loop: AbLoop, atSec: number): number | null {
  if (loop.aSec == null || loop.bSec == null) return null;
  return atSec >= loop.bSec ? loop.aSec : null;
}
