import { defaultStrip } from './default-strip';
import type {
  BlenderEffectType,
  BlenderModifierType,
  BlenderSceneDocument,
  BlenderSequencer,
  BlenderSequencerStrip,
  BlenderStripBlend,
} from './scene-types';
import { SEQUENCER_CATALOGUE, STRIP_COLOURS } from './sequencer';
import { arr } from './sequencer-arr';
import { bool } from './sequencer-bool';
import { clamp } from './sequencer-clamp';
import { int } from './sequencer-int';
import { keys } from './sequencer-keys';
import { obj } from './sequencer-obj';
import { oneOf } from './sequencer-one-of';
import { params } from './sequencer-params';
import { rgba } from './sequencer-rgba';
import { str } from './sequencer-str';
import { strList } from './sequencer-str-list';
import { uid } from './sequencer-uid';

function normalizeStrip(raw: unknown, seen: Set<string>): BlenderSequencerStrip {
  const s = obj(raw);
  const type = oneOf(s.type, SEQUENCER_CATALOGUE.stripTypes, 'colour');
  const fallback = defaultStrip(type);
  let id = str(s.id, fallback.id, 100);
  if (seen.has(id)) id = uid('strip');
  seen.add(id);
  const crop = obj(s.crop);
  const transform = obj(s.transform);
  const proxy = obj(s.proxy);
  const cache = obj(s.cache);
  const sound = obj(s.sound);
  const text = obj(s.text);
  const scene = obj(s.scene);
  const effect = obj(s.effect);
  return {
    id,
    name: str(s.name, fallback.name, 200),
    type,
    channel: int(s.channel, 1, 128, fallback.channel),
    startFrame: int(s.startFrame, -100000, 1000000, 1),
    durationFrames: int(s.durationFrames, 1, 1000000, 48),
    sourceStartFrame: int(s.sourceStartFrame, -100000, 1000000, 1),
    sourceDurationFrames: int(s.sourceDurationFrames, 1, 1000000, 48),
    source: str(s.source, '', 1000),
    color: rgba(s.color, STRIP_COLOURS[type]),
    colourTag: str(s.colourTag, '', 64),
    locked: bool(s.locked, false),
    muted: bool(s.muted, false),
    selected: bool(s.selected, false),
    speed: clamp(s.speed, 0.01, 100, 1),
    reverse: bool(s.reverse, false),
    freezeFrame: int(s.freezeFrame, -1, 1000000, -1),
    retimingKeys: keys(s.retimingKeys, 'sourceFrame') as { frame: number; sourceFrame: number }[],
    blendMode: oneOf(s.blendMode, SEQUENCER_CATALOGUE.blendModes, 'alphaOver') as BlenderStripBlend,
    alpha: clamp(s.alpha, 0, 1, 1),
    fadeInFrames: int(s.fadeInFrames, 0, 100000, 0),
    fadeOutFrames: int(s.fadeOutFrames, 0, 100000, 0),
    crop: {
      left: clamp(crop.left, 0, 1, 0),
      right: clamp(crop.right, 0, 1, 0),
      top: clamp(crop.top, 0, 1, 0),
      bottom: clamp(crop.bottom, 0, 1, 0),
    },
    transform: {
      x: clamp(transform.x, -10000, 10000, 0),
      y: clamp(transform.y, -10000, 10000, 0),
      scaleX: clamp(transform.scaleX, 0.001, 100, 1),
      scaleY: clamp(transform.scaleY, 0.001, 100, 1),
      rotation: clamp(transform.rotation, -3600, 3600, 0),
    },
    proxy: {
      enabled: bool(proxy.enabled, false),
      sizePercent: int(proxy.sizePercent, 5, 100, 50),
      buildOnLoad: bool(proxy.buildOnLoad, false),
    },
    cache: { raw: bool(cache.raw, true), prefetchFrames: int(cache.prefetchFrames, 0, 10000, 0) },
    colourSpace: str(s.colourSpace, 'sRGB', 64),
    deinterlace: bool(s.deinterlace, false),
    premultiply: bool(s.premultiply, false),
    modifiers: arr(s.modifiers)
      .slice(0, 128)
      .map((entry) => {
        const m = obj(entry);
        return {
          id: str(m.id, uid('modifier'), 100),
          type: oneOf(
            m.type,
            SEQUENCER_CATALOGUE.modifierTypes,
            'colourBalance',
          ) as BlenderModifierType,
          enabled: bool(m.enabled, true),
          params: params(m.params),
          maskStripId: str(m.maskStripId, '', 100),
        };
      }),
    sound: {
      volume: clamp(sound.volume, 0, 10, 1),
      pan: clamp(sound.pan, -1, 1, 0),
      pitch: clamp(sound.pitch, 0.01, 10, 1),
      waveformPeaks: arr(sound.waveformPeaks)
        .slice(0, 4096)
        .map((v) => clamp(v, 0, 1, 0)),
      volumeKeys: keys(sound.volumeKeys, 'value') as { frame: number; value: number }[],
      panKeys: keys(sound.panKeys, 'value') as { frame: number; value: number }[],
    },
    text: {
      body: str(text.body, 'Text', 2000),
      font: str(text.font, 'sans', 200),
      size: clamp(text.size, 1, 1000, 48),
      color: rgba(text.color, [1, 1, 1, 1]),
      alignment: oneOf(text.alignment, ['left', 'center', 'right'] as const, 'center'),
      boxWidth: clamp(text.boxWidth, 0.05, 1, 0.8),
      shadow: bool(text.shadow, true),
      outline: bool(text.outline, false),
      wrap: bool(text.wrap, true),
    },
    scene: {
      camera: str(scene.camera, '', 200),
      timeMode: oneOf(scene.timeMode, ['sequencer', 'scene'] as const, 'sequencer'),
      renderOverride: str(scene.renderOverride, '', 200),
    },
    effect: {
      type: oneOf(effect.type, SEQUENCER_CATALOGUE.effectTypes, 'crossfade') as BlenderEffectType,
      inputStripIds: strList(effect.inputStripIds, 16),
      params: params(effect.params),
    },
    metaChildIds: strList(s.metaChildIds),
  };
}

export function normalizeSequencer(document: BlenderSceneDocument): BlenderSequencer {
  const raw = obj(document.sequencer);
  const seen = new Set<string>();
  let strips = arr(raw.strips)
    .slice(0, 2048)
    .map((entry) => normalizeStrip(entry, seen));
  if (strips.length === 0) {
    strips = [
      defaultStrip('colour', {
        id: 'strip-colour',
        name: 'Colour',
        channel: 1,
        durationFrames: 96,
      }),
      defaultStrip('text', { id: 'strip-text', name: 'Title', channel: 3, durationFrames: 48 }),
      defaultStrip('sound', {
        id: 'strip-sound',
        name: 'Sound',
        channel: 1,
        startFrame: 1,
        durationFrames: 96,
      }),
    ];
    // Sound shares channel 1 in Blender by default layout; move colour below it visually.
    const colour = strips[0];
    if (colour) colour.channel = 2;
  }
  const preview = obj(raw.preview);
  const snap = obj(raw.snap);
  const range = obj(raw.previewRange);
  const frameStart = int(raw.frameStart, -100000, 1000000, 1);
  const sequencer: BlenderSequencer = {
    fps: clamp(raw.fps, 1, 240, 24),
    frameStart,
    frameEnd: Math.max(frameStart, int(raw.frameEnd, -100000, 1000000, 96)),
    currentFrame: int(raw.currentFrame, -100000, 1000000, frameStart),
    previewRange: {
      enabled: bool(range.enabled, false),
      start: int(range.start, -100000, 1000000, frameStart),
      end: int(range.end, -100000, 1000000, 96),
    },
    channelCount: int(raw.channelCount, 1, 128, 32),
    activeStripId: str(raw.activeStripId, strips[0]?.id ?? '', 100),
    selectionMode: oneOf(raw.selectionMode, ['single', 'box', 'channel'] as const, 'single'),
    snap: {
      toStrips: bool(snap.toStrips, true),
      toMarkers: bool(snap.toMarkers, true),
      toCurrentFrame: bool(snap.toCurrentFrame, true),
      thresholdFrames: int(snap.thresholdFrames, 0, 1000, 6),
    },
    preview: {
      scopes: arr(preview.scopes)
        .filter(
          (v): v is BlenderSequencer['preview']['scopes'][number] =>
            typeof v === 'string' && (SEQUENCER_CATALOGUE.scopes as readonly string[]).includes(v),
        )
        .slice(0, 4),
      safeAreas: bool(preview.safeAreas, true),
      metadata: bool(preview.metadata, false),
      proxySizePercent: int(preview.proxySizePercent, 5, 100, 100),
      cacheDisplay: bool(preview.cacheDisplay, false),
    },
    markers: arr(raw.markers)
      .slice(0, 512)
      .map((entry) => {
        const m = obj(entry);
        return {
          id: str(m.id, uid('marker'), 100),
          name: str(m.name, 'Marker', 200),
          frame: int(m.frame, -100000, 1000000, frameStart),
          camera: str(m.camera, '', 200),
        };
      }),
    strips,
    clipboard: arr(raw.clipboard)
      .slice(0, 128)
      .map((entry) => normalizeStrip(entry, new Set())),
  };
  if (sequencer.preview.scopes.length === 0) sequencer.preview.scopes = ['histogram', 'luma'];
  if (!strips.some((strip) => strip.id === sequencer.activeStripId)) {
    sequencer.activeStripId = strips[0]?.id ?? '';
  }
  document.sequencer = sequencer;
  return sequencer;
}
