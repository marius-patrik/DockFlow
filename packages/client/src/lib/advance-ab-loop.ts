import type { AbLoop } from '@dockflow/plugin-music/functions/music-playback';

/** Next A-B loop state when the user taps the loop button at `atSec`. */
export function advanceAbLoop(loop: AbLoop, atSec: number): AbLoop {
  if (loop.aSec == null) return { aSec: atSec, bSec: null };
  if (loop.bSec == null) {
    return atSec > loop.aSec ? { aSec: loop.aSec, bSec: atSec } : { aSec: atSec, bSec: null };
  }
  return { aSec: null, bSec: null };
}
