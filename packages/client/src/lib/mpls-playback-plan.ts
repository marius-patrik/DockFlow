import type { MplsPlaylist, MplsSegment } from './video-disc-navigation';

/** Ordered playback segments for a 1-based angle. Multi-angle
 * PlayItems resolve to that angle's clip (clamped to what exists). */
export function mplsPlaybackPlan(playlist: MplsPlaylist, angle = 1): MplsSegment[] {
  const wanted = Math.max(1, Math.floor(angle) || 1);
  let startSec = 0;
  return playlist.playItems.map((item) => {
    const clips = [item.clip, ...item.angleClips];
    const used = Math.min(wanted, clips.length);
    const clip = clips[used - 1] ?? item.clip;
    const segment: MplsSegment = {
      clip,
      clipFile: `BDMV/STREAM/${clip}.m2ts`,
      inSec: item.inSec,
      outSec: item.outSec,
      startSec,
      durationSec: item.durationSec,
      angle: used,
    };
    startSec += item.durationSec;
    return segment;
  });
}
