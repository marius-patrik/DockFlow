import type { BlenderSequencer, BlenderSequencerStrip } from './scene-types';

export function requireStrip(sequencer: BlenderSequencer, stripId?: string): BlenderSequencerStrip {
  const strip =
    sequencer.strips.find((candidate) => candidate.id === stripId) ??
    sequencer.strips.find((candidate) => candidate.id === sequencer.activeStripId) ??
    sequencer.strips[0];
  if (!strip) throw new Error('No strip selected');
  return strip;
}
