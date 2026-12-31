import { type AbLoop, type AbLoopAction, EMPTY_AB_LOOP } from './video-playback';

export function abLoopAction(loop: AbLoop, positionSec: number): AbLoopAction {
  if (loop.aSec === null || loop.bSec === null || positionSec < loop.bSec)
    return { kind: 'none', loop };
  if (loop.repeatsLeft === null) return { kind: 'seek-a', loop };
  if (loop.repeatsLeft > 0)
    return { kind: 'seek-a', loop: { ...loop, repeatsLeft: loop.repeatsLeft - 1 } };
  return { kind: 'finished', loop: EMPTY_AB_LOOP };
}
