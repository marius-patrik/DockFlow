import type { BlenderSequencerStrip } from './scene-types';

export const stripEnd = (strip: BlenderSequencerStrip): number =>
  strip.startFrame + strip.durationFrames - 1;
