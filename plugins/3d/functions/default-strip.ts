import type { BlenderSequencerStrip, BlenderStripType } from './scene-types';
import { STRIP_COLOURS } from './sequencer';
import { uid } from './sequencer-uid';

export function defaultStrip(
  type: BlenderStripType,
  overrides: Partial<BlenderSequencerStrip> = {},
): BlenderSequencerStrip {
  const base: BlenderSequencerStrip = {
    id: uid('strip'),
    name: `${type[0]?.toUpperCase() ?? ''}${type.slice(1)} strip`,
    type,
    channel: type === 'sound' ? 1 : 2,
    startFrame: 1,
    durationFrames: 48,
    sourceStartFrame: 1,
    sourceDurationFrames: 48,
    source: '',
    color: STRIP_COLOURS[type],
    colourTag: '',
    locked: false,
    muted: false,
    selected: false,
    speed: 1,
    reverse: false,
    freezeFrame: -1,
    retimingKeys: [],
    blendMode: 'alphaOver',
    alpha: 1,
    fadeInFrames: 0,
    fadeOutFrames: 0,
    crop: { left: 0, right: 0, top: 0, bottom: 0 },
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    proxy: { enabled: false, sizePercent: 50, buildOnLoad: false },
    cache: { raw: true, prefetchFrames: 0 },
    colourSpace: 'sRGB',
    deinterlace: false,
    premultiply: false,
    modifiers: [],
    sound: { volume: 1, pan: 0, pitch: 1, waveformPeaks: [], volumeKeys: [], panKeys: [] },
    text: {
      body: 'Text',
      font: 'sans',
      size: 48,
      color: [1, 1, 1, 1],
      alignment: 'center',
      boxWidth: 0.8,
      shadow: true,
      outline: false,
      wrap: true,
    },
    scene: { camera: '', timeMode: 'sequencer', renderOverride: '' },
    effect: { type: 'crossfade', inputStripIds: [], params: {} },
    metaChildIds: [],
  };
  return { ...base, ...overrides };
}
