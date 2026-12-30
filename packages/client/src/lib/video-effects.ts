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

export const EFFECT_BY_ID = new Map(VIDEO_EFFECTS.map((effect) => [effect.id, effect]));

// ------------------------------------------------------------ chain --

export interface VideoChainEntry {
  id: string;
  bypassed: boolean;
}

export interface VideoChainPreset {
  name: string;
  entries: VideoChainEntry[];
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

// ------------------------------------------------------------- cost --

export interface ChainCost {
  /** Relative units at the requested resolution/fps. */
  units: number;
  activeCount: number;
  verdict: 'realtime' | 'headroom' | 'heavy';
  note: string;
}

// ------------------------------------------------- live adjustments --

export interface VideoAdjustmentsLike {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}
