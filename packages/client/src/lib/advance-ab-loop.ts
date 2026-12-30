import type { AbLoop } from './video-playback';

/** Next A-B loop state when the user taps the loop button at `atSec`. */
export function advanceAbLoop(loop: AbLoop, atSec: number): AbLoop {
  if (loop.aSec == null) return { aSec: atSec, bSec: null, repeatsLeft: null };
  if (loop.bSec == null) {
    return atSec > loop.aSec
      ? { ...loop, bSec: atSec }
      : { aSec: atSec, bSec: null, repeatsLeft: null };
  }
  return { aSec: null, bSec: null, repeatsLeft: null };
}
