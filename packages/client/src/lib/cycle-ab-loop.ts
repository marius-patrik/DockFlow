import { type AbLoop, EMPTY_AB_LOOP } from './video-playback';

/** A → B → clear cycle (VLC L key), B must be after A. */
export function cycleAbLoop(loop: AbLoop, positionSec: number): AbLoop {
  if (loop.aSec === null) return { aSec: positionSec, bSec: null, repeatsLeft: null };
  if (loop.bSec === null) {
    if (positionSec <= loop.aSec) return { aSec: positionSec, bSec: null, repeatsLeft: null };
    return { ...loop, bSec: positionSec };
  }
  return EMPTY_AB_LOOP;
}
