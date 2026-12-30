import { normalizeSequencer } from './normalize-sequencer';
import type { BlenderSceneDocument, BlenderSequencerStrip } from './scene-types';
import type { SequencerEvaluation } from './sequencer';
import { clamp } from './sequencer-clamp';
import { int } from './sequencer-int';
import { interpolateKeys } from './sequencer-interpolate-keys';
import { sourceFrameAt } from './source-frame-at';
import { stripEnd } from './strip-end';

function fadeAlpha(strip: BlenderSequencerStrip, frame: number): number {
  let alpha = strip.alpha;
  const local = frame - strip.startFrame;
  if (strip.fadeInFrames > 0) alpha *= Math.min(1, Math.max(0, (local + 1) / strip.fadeInFrames));
  const remaining = stripEnd(strip) - frame;
  if (strip.fadeOutFrames > 0) {
    alpha *= Math.min(1, Math.max(0, (remaining + 1) / strip.fadeOutFrames));
  }
  return alpha;
}

function applyModifiers(
  strip: BlenderSequencerStrip,
  color: [number, number, number, number],
): [number, number, number, number] {
  let [r, g, b, a] = color;
  for (const modifier of strip.modifiers) {
    if (!modifier.enabled) continue;
    const p = modifier.params;
    if (modifier.type === 'brightContrast') {
      const brightness = p.brightness ?? 0;
      const contrast = p.contrast ?? 0;
      const apply = (v: number) => clamp((v - 0.5) * (1 + contrast) + 0.5 + brightness, 0, 1, v);
      r = apply(r);
      g = apply(g);
      b = apply(b);
    } else if (modifier.type === 'colourBalance' || modifier.type === 'whiteBalance') {
      r = clamp(r * (p.red ?? 1), 0, 1, r);
      g = clamp(g * (p.green ?? 1), 0, 1, g);
      b = clamp(b * (p.blue ?? 1), 0, 1, b);
    } else if (modifier.type === 'hueCorrect') {
      const shift = p.hue ?? 0;
      const nr = clamp(r + shift * (g - b), 0, 1, r);
      const ng = clamp(g + shift * (b - r), 0, 1, g);
      const nb = clamp(b + shift * (r - g), 0, 1, b);
      r = nr;
      g = ng;
      b = nb;
    } else if (modifier.type === 'tonemap' || modifier.type === 'sequencerTonemap') {
      const exposure = 2 ** (p.exposure ?? 0);
      const map = (v: number) => 1 - Math.exp(-v * exposure);
      r = map(r);
      g = map(g);
      b = map(b);
    } else if (modifier.type === 'curves') {
      const gamma = p.gamma ?? 1;
      r = r ** gamma;
      g = g ** gamma;
      b = b ** gamma;
    }
  }
  return [r, g, b, a];
}

export function evaluateSequencer(
  document: BlenderSceneDocument,
  frame?: number,
): SequencerEvaluation {
  const sequencer = normalizeSequencer(document);
  const at = int(frame, -100000, 1000000, sequencer.currentFrame);
  const warnings: string[] = [];
  const active = sequencer.strips
    .filter((strip) => !strip.muted && at >= strip.startFrame && at <= stripEnd(strip))
    .sort((a, b) => a.channel - b.channel);
  // Channel overlaps among active visual strips.
  const byChannel = new Map<number, number>();
  for (const strip of active) byChannel.set(strip.channel, (byChannel.get(strip.channel) ?? 0) + 1);
  for (const [channel, count] of byChannel) {
    if (count > 1)
      warnings.push(`Channel ${channel} has ${count} overlapping strips at frame ${at}`);
  }
  let composite: [number, number, number, number] = [0, 0, 0, 0];
  const activeStrips: SequencerEvaluation['activeStrips'] = [];
  const audio: SequencerEvaluation['audio'] = [];
  const texts: SequencerEvaluation['texts'] = [];
  for (const strip of active) {
    const alpha = fadeAlpha(strip, at);
    const base = strip.type === 'text' ? strip.text.color : strip.color;
    const color = applyModifiers(strip, base);
    activeStrips.push({
      id: strip.id,
      name: strip.name,
      type: strip.type,
      channel: strip.channel,
      sourceFrame: sourceFrameAt(strip, at),
      alpha,
      color,
    });
    if (strip.type === 'sound') {
      audio.push({
        stripId: strip.id,
        name: strip.name,
        volume: interpolateKeys(strip.sound.volumeKeys, at, strip.sound.volume) * alpha,
        pan: clamp(interpolateKeys(strip.sound.panKeys, at, strip.sound.pan), -1, 1, 0),
        pitch: strip.sound.pitch * strip.speed,
      });
      continue;
    }
    if (strip.type === 'text') texts.push({ stripId: strip.id, body: strip.text.body });
    if (strip.type === 'effect') {
      if (strip.effect.inputStripIds.length === 0) {
        warnings.push(`Effect strip ${strip.name} has no inputs`);
      }
      if (strip.effect.type === 'glow') {
        const glow = strip.effect.params.threshold ?? 0.5;
        composite = composite.map((v, i) =>
          i < 3 ? clamp(v + Math.max(0, v - glow) * 0.5, 0, 1, v) : v,
        ) as [number, number, number, number];
      }
      continue;
    }
    if (strip.type === 'adjustment' || strip.type === 'mask' || strip.type === 'meta') continue;
    const a = clamp(alpha * color[3], 0, 1, 0);
    if (strip.blendMode === 'replace') {
      composite = [color[0], color[1], color[2], Math.max(composite[3], a)];
    } else if (strip.blendMode === 'add') {
      composite = [
        clamp(composite[0] + color[0] * a, 0, 1, 0),
        clamp(composite[1] + color[1] * a, 0, 1, 0),
        clamp(composite[2] + color[2] * a, 0, 1, 0),
        Math.max(composite[3], a),
      ];
    } else if (strip.blendMode === 'subtract') {
      composite = [
        clamp(composite[0] - color[0] * a, 0, 1, 0),
        clamp(composite[1] - color[1] * a, 0, 1, 0),
        clamp(composite[2] - color[2] * a, 0, 1, 0),
        Math.max(composite[3], a),
      ];
    } else if (strip.blendMode === 'multiply') {
      composite = [
        composite[0] * (1 - a + color[0] * a),
        composite[1] * (1 - a + color[1] * a),
        composite[2] * (1 - a + color[2] * a),
        Math.max(composite[3], a),
      ];
    } else if (strip.blendMode === 'screen') {
      const screen = (bg: number, fg: number) => 1 - (1 - bg) * (1 - fg * a);
      composite = [
        screen(composite[0], color[0]),
        screen(composite[1], color[1]),
        screen(composite[2], color[2]),
        Math.max(composite[3], a),
      ];
    } else {
      // alphaOver / alphaUnder approximated as over in channel order.
      composite = [
        color[0] * a + composite[0] * (1 - a),
        color[1] * a + composite[1] * (1 - a),
        color[2] * a + composite[2] * (1 - a),
        a + composite[3] * (1 - a),
      ];
    }
  }
  const luma = 0.2126 * composite[0] + 0.7152 * composite[1] + 0.0722 * composite[2];
  const histogram = new Array<number>(16).fill(0);
  for (const strip of activeStrips) {
    const value = 0.2126 * strip.color[0] + 0.7152 * strip.color[1] + 0.0722 * strip.color[2];
    const bin = Math.min(15, Math.floor(value * 16));
    histogram[bin] = (histogram[bin] ?? 0) + 1;
  }
  const lumas = activeStrips.map(
    (strip) => 0.2126 * strip.color[0] + 0.7152 * strip.color[1] + 0.0722 * strip.color[2],
  );
  return {
    frame: at,
    activeStrips,
    meanColor: composite,
    audio,
    mixVolume: audio.reduce((sum, entry) => sum + entry.volume, 0),
    texts,
    scopes: {
      histogram,
      luma,
      waveformMin: lumas.length ? Math.min(...lumas) : 0,
      waveformMax: lumas.length ? Math.max(...lumas) : 0,
      vectorscope: [composite[0] - luma, composite[2] - luma],
    },
    warnings,
  };
}
