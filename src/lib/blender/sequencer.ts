import type {
  BlenderEffectType,
  BlenderModifierType,
  BlenderSceneDocument,
  BlenderSequencer,
  BlenderSequencerStrip,
  BlenderStripBlend,
  BlenderStripType,
} from './scene-types';

/** Video Sequencer engine (slice 34, §16): timeline/strip model,
 * frame evaluation (source mapping, blend/fades, audio mix, text,
 * scopes), render/mixdown plan, magnetic snapping and operators.
 * Pure + shared client/server; edits run server-side. */

export const SEQUENCER_CATALOGUE = {
  stripTypes: [
    'movie',
    'image',
    'imageSequence',
    'sound',
    'scene',
    'mask',
    'meta',
    'adjustment',
    'text',
    'colour',
    'effect',
  ],
  effectTypes: [
    'crossfade',
    'gammaCross',
    'wipe',
    'glow',
    'transform',
    'speedControl',
    'multicam',
    'gaussianBlur',
    'colour',
    'adjustment',
  ],
  blendModes: ['replace', 'alphaOver', 'alphaUnder', 'add', 'subtract', 'multiply', 'screen'],
  modifierTypes: [
    'colourBalance',
    'curves',
    'hueCorrect',
    'brightContrast',
    'mask',
    'whiteBalance',
    'tonemap',
    'sequencerTonemap',
  ],
  scopes: ['histogram', 'waveform', 'vectorscope', 'luma'],
  operators: [
    'updateSettings',
    'addStrip',
    'removeStrip',
    'duplicateStrip',
    'splitStrip',
    'slipStrip',
    'slideStrip',
    'moveStrip',
    'renameStrip',
    'toggleLock',
    'toggleMute',
    'selectStrip',
    'setSpeed',
    'toggleReverse',
    'freezeFrame',
    'addRetimingKey',
    'addTransition',
    'addEffect',
    'addModifier',
    'removeModifier',
    'groupMeta',
    'ungroupMeta',
    'addMarker',
    'removeMarker',
    'setPreviewRange',
    'setCurrentFrame',
    'multicamSelect',
    'copyStrip',
    'pasteStrip',
    'updateStrip',
  ],
} as const;

export type SequencerOperator = (typeof SEQUENCER_CATALOGUE.operators)[number];

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};
const int = (value: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(value, min, max, fallback));
const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
const str = (value: unknown, fallback: string, max = 500): string =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strList = (value: unknown, max = 512): string[] =>
  [
    ...new Set(
      arr(value)
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.slice(0, 100)),
    ),
  ].slice(0, max);
const rgba = (
  value: unknown,
  fallback: [number, number, number, number],
): [number, number, number, number] => {
  const a = arr(value);
  return [0, 1, 2, 3].map((i) => clamp(a[i], 0, 1, fallback[i] ?? 0)) as [
    number,
    number,
    number,
    number,
  ];
};
const params = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [key, entry] of Object.entries(obj(value)).slice(0, 64)) {
    if (typeof entry === 'number' && Number.isFinite(entry)) out[key.slice(0, 64)] = entry;
  }
  return out;
};
const keys = (value: unknown, valueKey: 'value' | 'sourceFrame') =>
  arr(value)
    .slice(0, 512)
    .map((entry) => {
      const k = obj(entry);
      return {
        frame: int(k.frame, -100000, 1000000, 1),
        [valueKey]: clamp(k[valueKey], -100000, 1000000, 0),
      };
    })
    .sort((a, b) => a.frame - b.frame);

let counter = 0;
const uid = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${++counter}`;

const STRIP_COLOURS: Record<BlenderStripType, [number, number, number, number]> = {
  movie: [0.25, 0.45, 0.85, 1],
  image: [0.3, 0.7, 0.45, 1],
  imageSequence: [0.35, 0.75, 0.5, 1],
  sound: [0.2, 0.75, 0.75, 1],
  scene: [0.85, 0.55, 0.25, 1],
  mask: [0.6, 0.6, 0.65, 1],
  meta: [0.5, 0.4, 0.8, 1],
  adjustment: [0.9, 0.8, 0.3, 1],
  text: [0.95, 0.95, 0.95, 1],
  colour: [0.15, 0.15, 0.2, 1],
  effect: [0.85, 0.35, 0.55, 1],
};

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

export const stripEnd = (strip: BlenderSequencerStrip): number =>
  strip.startFrame + strip.durationFrames - 1;

function interpolateKeys(
  keyframes: { frame: number; value: number }[],
  frame: number,
  fallback: number,
): number {
  if (keyframes.length === 0) return fallback;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return fallback;
  if (frame <= first.frame) return first.value;
  if (frame >= last.frame) return last.value;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (a && b && frame <= b.frame) {
      const t = b.frame === a.frame ? 0 : (frame - a.frame) / (b.frame - a.frame);
      return a.value + (b.value - a.value) * t;
    }
  }
  return fallback;
}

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

export interface SequencerEvaluation {
  frame: number;
  activeStrips: {
    id: string;
    name: string;
    type: BlenderStripType;
    channel: number;
    sourceFrame: number;
    alpha: number;
    color: [number, number, number, number];
  }[];
  meanColor: [number, number, number, number];
  audio: { stripId: string; name: string; volume: number; pan: number; pitch: number }[];
  mixVolume: number;
  texts: { stripId: string; body: string }[];
  scopes: {
    histogram: number[];
    luma: number;
    waveformMin: number;
    waveformMax: number;
    vectorscope: [number, number];
  };
  warnings: string[];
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

export function requireStrip(sequencer: BlenderSequencer, stripId?: string): BlenderSequencerStrip {
  const strip =
    sequencer.strips.find((candidate) => candidate.id === stripId) ??
    sequencer.strips.find((candidate) => candidate.id === sequencer.activeStripId) ??
    sequencer.strips[0];
  if (!strip) throw new Error('No strip selected');
  return strip;
}

export function mergePatch(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    const current = target[key];
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      current &&
      typeof current === 'object' &&
      !Array.isArray(current)
    ) {
      mergePatch(current as Record<string, unknown>, value as Record<string, unknown>);
    } else {
      target[key] = value;
    }
  }
}
