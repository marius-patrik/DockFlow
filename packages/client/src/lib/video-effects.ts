/**
 * Video slice 31 (parity §34): the named VLC effects & filters set
 * as data, plus the chain layer over it. The effects themselves
 * live in the audio chain (video-audio.ts) and display effects
 * (video-display.ts); this engine catalogues every named effect,
 * orders/bypasses chain entries, saves/loads presets, estimates
 * relative CPU cost and builds the live adjustment CSS filter used
 * for instant preview while the server pipeline reopens exactly.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type VideoEffectKind = 'audio' | 'video';
export type VideoEffectLive = 'client' | 'server';

export interface VideoEffectDef {
  id: string;
  kind: VideoEffectKind;
  label: string;
  section: string;
  ffmpeg: string;
  live: VideoEffectLive;
  /** Relative CPU units at 1080p30 (audio: per second of audio). */
  cpuCost: number;
}

const def = (
  kind: VideoEffectKind,
  id: string,
  label: string,
  section: string,
  ffmpeg: string,
  live: VideoEffectLive,
  cpuCost: number,
): VideoEffectDef => ({ id: `${kind}.${id}`, kind, label, section, ffmpeg, live, cpuCost });

export const VIDEO_EFFECTS: VideoEffectDef[] = [
  def('audio', 'eq', 'Equalizer (10-band)', 'audio', 'equalizer', 'server', 2),
  def('audio', 'compressor', 'Compressor', 'audio', 'acompressor', 'server', 1),
  def('audio', 'spatializer', 'Spatializer / widen', 'audio', 'pan (width matrix)', 'server', 1),
  def('audio', 'pitch', 'Pitch shift', 'audio', 'rubberband', 'server', 6),
  def('audio', 'karaoke', 'Karaoke vocal removal', 'audio', 'pan (centre cut)', 'server', 1),
  def('audio', 'stereoMono', 'Stereo to mono', 'audio', 'aformat=mono', 'server', 0.5),
  def('audio', 'gain', 'Gain / preamp', 'audio', 'volume', 'client', 0.2),
  def('audio', 'normalisation', 'Loudness normalisation', 'audio', 'loudnorm', 'server', 4),
  def('audio', 'resampler', 'Resampler quality', 'audio', 'aresample', 'server', 1),
  def('audio', 'channelMatrix', 'Channel remapping matrix', 'audio', 'pan (matrix)', 'server', 0.5),
  def('audio', 'replayGain', 'ReplayGain', 'audio', 'volume (tag gain)', 'server', 0.2),
  def(
    'audio',
    'dialogue',
    'Dialogue enhancement',
    'audio',
    'pan + equalizer + acompressor',
    'server',
    2,
  ),

  def(
    'video',
    'adjust',
    'Brightness/contrast/hue/saturation/gamma',
    'display',
    'eq + hue',
    'client',
    2,
  ),
  def('video', 'sharpen', 'Sharpen', 'display', 'unsharp', 'server', 3),
  def(
    'video',
    'cropRotate',
    'Crop / rotate / mirror / flip / zoom',
    'display',
    'crop + transpose + hflip/vflip',
    'client',
    2,
  ),
  def('video', 'blur', 'Blur', 'display', 'gblur', 'server', 4),
  def('video', 'motionBlur', 'Motion blur', 'display', 'tmix', 'server', 3),
  def('video', 'gradient', 'Gradient', 'display', 'gradients + blend', 'server', 3),
  def('video', 'edge', 'Edge detection', 'display', 'edgedetect', 'server', 4),
  def('video', 'emboss', 'Emboss', 'display', 'convolution', 'server', 4),
  def('video', 'invert', 'Invert', 'display', 'negate', 'client', 1),
  def('video', 'sepia', 'Sepia', 'display', 'colorchannelmixer', 'client', 1),
  def('video', 'posterize', 'Posterize', 'display', 'elbg', 'server', 5),
  def('video', 'grain', 'Film grain', 'display', 'noise', 'server', 2),
  def('video', 'water', 'Water surface', 'display', 'geq (sine shift)', 'server', 9),
  def('video', 'psychedelic', 'Psychedelic', 'display', 'hue (animated)', 'server', 2),
  def(
    'video',
    'kaleidoscope',
    'Kaleidoscope',
    'display',
    'split + hflip/vflip + stack',
    'server',
    5,
  ),
  def('video', 'puzzle', 'Puzzle', 'display', 'crop + shuffle + stack', 'server', 5),
  def('video', 'threshold', 'Colour threshold', 'display', 'lutyuv (luma threshold)', 'server', 2),
  def('video', 'chromaKey', 'Chroma key', 'display', 'chromakey', 'server', 4),
  def(
    'video',
    'overlay',
    'Logo / text / timecode overlay',
    'display',
    'overlay + drawtext',
    'server',
    2,
  ),
  def(
    'video',
    'deinterlace',
    'Deinterlace + IVTC',
    'display',
    'yadif/bwdif + detelecine',
    'server',
    6,
  ),
  def('video', 'toneMap', 'HDR tone mapping', 'display', 'zscale + tonemap', 'server', 8),
];

const EFFECT_BY_ID = new Map(VIDEO_EFFECTS.map((effect) => [effect.id, effect]));

export function searchVideoEffects(query: string): VideoEffectDef[] {
  const folded = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!folded) return VIDEO_EFFECTS;
  return VIDEO_EFFECTS.filter((effect) =>
    `${effect.kind} ${effect.label} ${effect.ffmpeg} ${effect.id}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .includes(folded),
  );
}

// ------------------------------------------------------------ chain --

export interface VideoChainEntry {
  id: string;
  bypassed: boolean;
}

export interface VideoChainPreset {
  name: string;
  entries: VideoChainEntry[];
}

/** Junk-tolerant: unknown ids dropped, duplicates keep first. */
export function normaliseChain(input: unknown): VideoChainEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const entries: VideoChainEntry[] = [];
  for (const raw of input) {
    const id =
      typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string'
          ? (raw as { id: string }).id
          : null;
    if (!id || !EFFECT_BY_ID.has(id) || seen.has(id)) continue;
    seen.add(id);
    entries.push({
      id,
      bypassed:
        raw !== null &&
        typeof raw === 'object' &&
        (raw as { bypassed?: unknown }).bypassed === true,
    });
  }
  return entries;
}

export function chainAdd(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  const entries = normaliseChain(chain);
  if (!EFFECT_BY_ID.has(id) || entries.some((entry) => entry.id === id)) return entries;
  return [...entries, { id, bypassed: false }];
}

export function chainRemove(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  return normaliseChain(chain).filter((entry) => entry.id !== id);
}

export function chainToggleBypass(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  return normaliseChain(chain).map((entry) =>
    entry.id === id ? { ...entry, bypassed: !entry.bypassed } : entry,
  );
}

/** Move one step; edges are a no-op, never a wrap. */
export function chainMove(
  chain: VideoChainEntry[],
  id: string,
  direction: 1 | -1,
): VideoChainEntry[] {
  const entries = normaliseChain(chain);
  const index = entries.findIndex((entry) => entry.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= entries.length) return entries;
  const next = [...entries];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}

export const VIDEO_CHAIN_PRESETS: VideoChainPreset[] = [
  { name: 'Clean', entries: [] },
  {
    name: 'Night audio',
    entries: [
      { id: 'audio.normalisation', bypassed: false },
      { id: 'audio.compressor', bypassed: false },
      { id: 'audio.eq', bypassed: false },
    ],
  },
  {
    name: 'Dialogue',
    entries: [
      { id: 'audio.dialogue', bypassed: false },
      { id: 'audio.normalisation', bypassed: false },
    ],
  },
  {
    name: 'Vintage film',
    entries: [
      { id: 'video.sepia', bypassed: false },
      { id: 'video.grain', bypassed: false },
      { id: 'video.blur', bypassed: true },
    ],
  },
  {
    name: 'Mono check',
    entries: [
      { id: 'audio.channelMatrix', bypassed: false },
      { id: 'audio.stereoMono', bypassed: false },
    ],
  },
];

export function serialiseChainPreset(preset: VideoChainPreset): string {
  return JSON.stringify({
    name: preset.name.slice(0, 80) || 'Preset',
    entries: normaliseChain(preset.entries),
  });
}

/** Parse a saved preset; junk yields null, never a throw. */
export function parseChainPreset(raw: string | null | undefined): VideoChainPreset | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const name = (parsed as { name?: unknown }).name;
    return {
      name: typeof name === 'string' && name.trim() ? name.slice(0, 80) : 'Preset',
      entries: normaliseChain((parsed as { entries?: unknown }).entries),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse video chain preset',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

// ------------------------------------------------------------- cost --

export interface ChainCost {
  /** Relative units at the requested resolution/fps. */
  units: number;
  activeCount: number;
  verdict: 'realtime' | 'headroom' | 'heavy';
  note: string;
}

/**
 * Relative CPU estimate: video effects scale with pixel rate
 * against 1080p30, audio effects are flat. Units are comparative
 * within Dockflow, not a benchmark claim.
 */
export function chainCost(
  chain: VideoChainEntry[],
  frame: { width?: number; height?: number; fps?: number } = {},
): ChainCost {
  const width = clamp(frame.width, 16, 15360, 1920);
  const height = clamp(frame.height, 16, 8640, 1080);
  const fps = clamp(frame.fps, 1, 240, 30);
  const pixelScale = (width * height * fps) / (1920 * 1080 * 30);
  let units = 0;
  let activeCount = 0;
  for (const entry of normaliseChain(chain)) {
    if (entry.bypassed) continue;
    const effect = EFFECT_BY_ID.get(entry.id)!;
    activeCount += 1;
    units += effect.kind === 'video' ? effect.cpuCost * pixelScale : effect.cpuCost;
  }
  units = Math.round(units * 10) / 10;
  const verdict = units <= 12 ? 'realtime' : units <= 30 ? 'headroom' : 'heavy';
  return {
    units,
    activeCount,
    verdict,
    note:
      verdict === 'realtime'
        ? 'Realtime on typical hardware at this size/rate'
        : verdict === 'headroom'
          ? 'Needs headroom; consider a lower transcode size'
          : 'Heavy chain; expect transcode lag or dropped frames',
  };
}

// ------------------------------------------------- live adjustments --

export interface VideoAdjustmentsLike {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/**
 * Instant CSS preview of the adjustment sliders (the server eq/hue
 * chain remains exact on reopen). Gamma has no CSS equivalent and
 * is approximated with a brightness curve factor, stated in UI.
 */
export function liveAdjustmentCssFilter(
  adjustments: Partial<VideoAdjustmentsLike> | null | undefined,
): string | undefined {
  const brightness = clamp(adjustments?.brightness, -1, 1, 0);
  const contrast = clamp(adjustments?.contrast, 0, 3, 1);
  const saturation = clamp(adjustments?.saturation, 0, 3, 1);
  const gamma = clamp(adjustments?.gamma, 0.1, 10, 1);
  const hue = clamp(adjustments?.hue, -180, 180, 0);
  const parts: string[] = [];
  const cssBrightness = (1 + brightness) * gamma ** -0.25;
  if (Math.abs(cssBrightness - 1) > 0.001) parts.push(`brightness(${round(cssBrightness)})`);
  if (Math.abs(contrast - 1) > 0.001) parts.push(`contrast(${round(contrast)})`);
  if (Math.abs(saturation - 1) > 0.001) parts.push(`saturate(${round(saturation)})`);
  if (Math.abs(hue) > 0.5) parts.push(`hue-rotate(${round(hue)}deg)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Split-preview geometry: before left, after right, % clamped. */
export function splitPreviewPlan(percent: unknown): {
  percent: number;
  beforeClip: string;
  afterClip: string;
} {
  const clamped = Math.round(clamp(percent, 0, 100, 50));
  return {
    percent: clamped,
    beforeClip: `inset(0 ${100 - clamped}% 0 0)`,
    afterClip: `inset(0 0 0 ${clamped}%)`,
  };
}

/** Luma threshold filter; level 0 = off, else 1..254. */
export function thresholdFilter(level: unknown): string | null {
  const value = Math.round(clamp(level, 0, 254, 0));
  if (value <= 0) return null;
  return `lutyuv=y='if(gt(val,${value}),255,0)':u=128:v=128`;
}
