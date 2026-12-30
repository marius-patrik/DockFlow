import type { BlenderSequencerStrip } from './scene-types';
import { interpolateKeys } from './sequencer-interpolate-keys';

/** Map a timeline frame to the strip's source frame. */
export function sourceFrameAt(strip: BlenderSequencerStrip, frame: number): number {
  if (strip.freezeFrame >= 0) return strip.freezeFrame;
  const local = frame - strip.startFrame;
  if (strip.retimingKeys.length > 0) {
    return Math.round(
      interpolateKeys(
        strip.retimingKeys.map((k) => ({ frame: k.frame, value: k.sourceFrame })),
        local,
        strip.sourceStartFrame,
      ),
    );
  }
  const offset = local * strip.speed;
  const mapped = strip.reverse
    ? strip.sourceStartFrame + strip.sourceDurationFrames - 1 - offset
    : strip.sourceStartFrame + offset;
  return Math.round(mapped);
}
