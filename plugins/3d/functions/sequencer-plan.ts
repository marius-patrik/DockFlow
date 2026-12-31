import { normalizeSequencer } from './normalize-sequencer';
import type { BlenderSceneDocument } from './scene-types';
import { stripEnd } from './strip-end';

export function sequencerPlan(document: BlenderSceneDocument) {
  const sequencer = normalizeSequencer(document);
  const start = sequencer.previewRange.enabled
    ? sequencer.previewRange.start
    : sequencer.frameStart;
  const end = sequencer.previewRange.enabled ? sequencer.previewRange.end : sequencer.frameEnd;
  const frameCount = Math.max(0, end - start + 1);
  const conflicts: string[] = [];
  const sorted = [...sequencer.strips].sort(
    (a, b) => a.channel - b.channel || a.startFrame - b.startFrame,
  );
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    if (prev && next && prev.channel === next.channel && next.startFrame <= stripEnd(prev)) {
      conflicts.push(`${prev.name} overlaps ${next.name} on channel ${prev.channel}`);
    }
  }
  const render = document.render;
  return {
    fps: sequencer.fps,
    frameStart: start,
    frameEnd: end,
    frameCount,
    durationSeconds: frameCount / sequencer.fps,
    stripCount: sequencer.strips.length,
    channelCount: sequencer.channelCount,
    markerCount: sequencer.markers.length,
    soundStripCount: sequencer.strips.filter((s) => s.type === 'sound').length,
    conflicts,
    output: render
      ? `${render.output.width}x${render.output.height} ${render.output.format} @ ${sequencer.fps}fps`
      : `${sequencer.fps}fps (no render settings yet)`,
    audioMixdown: sequencer.strips
      .filter((s) => s.type === 'sound' && !s.muted)
      .map((s) => `${s.name} vol ${s.sound.volume} pan ${s.sound.pan}`),
  };
}
