import { clamp } from './video-playback-depth';

export function timeshiftPlan(input: {
  pausedForSec: number;
  bitrateKbps: number;
  capMinutes?: number | undefined;
}) {
  const paused = clamp(input.pausedForSec, 0, 86_400, 0);
  const bitrate = clamp(input.bitrateKbps, 0, 200_000, 0);
  const capSec = clamp(input.capMinutes ?? 120, 1, 1440, 120) * 60;
  const bufferedSec = Math.min(paused, capSec);
  return {
    bufferedSec,
    capSec,
    capped: paused > capSec,
    droppedSec: Math.max(0, paused - capSec),
    estimatedBytes: Math.round((bufferedSec * bitrate * 1000) / 8),
    resumeBehindLiveSec: bufferedSec,
  };
}
