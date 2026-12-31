import { clamp, type StopBehaviour } from './video-playback-depth';

export function stopPlan(positionSec: number, behaviour: StopBehaviour) {
  const position = clamp(positionSec, 0, Number.MAX_SAFE_INTEGER, 0);
  return behaviour === 'clear-position'
    ? { action: 'stop' as const, seekToSec: 0, resumeSec: 0, keepsPosition: false }
    : { action: 'stop' as const, seekToSec: position, resumeSec: position, keepsPosition: true };
}
