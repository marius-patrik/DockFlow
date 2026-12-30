import { normalizeSequencer } from './normalize-sequencer';
import type { BlenderSceneDocument } from './scene-types';
import { stripEnd } from './strip-end';

export function snapFrame(document: BlenderSceneDocument, frame: number): number {
  const sequencer = normalizeSequencer(document);
  const threshold = sequencer.snap.thresholdFrames;
  if (threshold <= 0) return Math.round(frame);
  const candidates: number[] = [];
  if (sequencer.snap.toStrips) {
    for (const strip of sequencer.strips) candidates.push(strip.startFrame, stripEnd(strip) + 1);
  }
  if (sequencer.snap.toMarkers) {
    for (const marker of sequencer.markers) candidates.push(marker.frame);
  }
  if (sequencer.snap.toCurrentFrame) candidates.push(sequencer.currentFrame);
  let best = Math.round(frame);
  let bestDistance = threshold + 1;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - frame);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
}
