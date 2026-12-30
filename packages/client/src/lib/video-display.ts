/**
 * Video slice 11 (parity §8 display & adjustments + §9 window):
 * pure display geometry (aspect / crop / zoom / fit / rotate / flip),
 * the server effect-filter catalogue (ffmpeg filter strings for every
 * named VLC effect), deinterlace-mode mapping, HDR tone-mapping and
 * colour-space conversion chains, overlay builders (logo / marquee /
 * timecode / scopes) and per-file vs global persistence shapes.
 *
 * Geometry is client-live (CSS transform on the playback surface, no
 * pipeline restart); effects are server filters (the server prepares
 * every byte, ADR-0017) applied by reopening the session at position,
 * the same pattern as the slice-9 audio-delay sync. Snapshot takes the
 * same state and applies geometry + effects to the still server-side.
 */
// ---------------------------------------------------------------- geometry

export const ASPECT_PRESETS = [
  'default',
  '16:9',
  '4:3',
  '1:1',
  '16:10',
  '2.21:1',
  'custom',
] as const;
export type AspectPreset = (typeof ASPECT_PRESETS)[number];
export const CROP_PRESETS = ['none', '16:9', '16:10', '4:3', '1:1', 'custom'] as const;
export type CropPreset = (typeof CROP_PRESETS)[number];
export const FIT_MODES = ['fit', 'fill', 'stretch', 'original'] as const;
export type FitMode = (typeof FIT_MODES)[number];
export const ZOOM_PRESETS = [0.5, 1, 2] as const;
export interface CropRect {
  /** Fractions of the frame, 0..1. */
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface DisplayState {
  aspect: AspectPreset;
  customAspect: number;
  crop: CropPreset;
  customCrop: number;
  /** Interactive crop rectangle; null = preset crop only. */
  cropRect: CropRect | null;
  fit: FitMode;
  /** 0.5 / 1 / 2 presets or any interactive magnification 0.25..8. */
  zoom: number;
  panX: number;
  panY: number;
  rotation: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
}
export const DEFAULT_DISPLAY: DisplayState = {
  aspect: 'default',
  customAspect: 16 / 9,
  crop: 'none',
  customCrop: 16 / 9,
  cropRect: null,
  fit: 'fit',
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
};
export interface DisplayStyle {
  objectFit: 'contain' | 'cover' | 'fill' | 'none';
  transform: string;
}
// ----------------------------------------------------------------- effects

export const DEINTERLACE_MODES = [
  'off',
  'blend',
  'bob',
  'discard',
  'linear',
  'mean',
  'x',
  'yadif',
  'bwdif',
  'w3fdif',
  'phosphor',
] as const;
export type DeinterlaceMode = (typeof DEINTERLACE_MODES)[number];
export const TONE_MAP_CURVES = [
  'off',
  'hable',
  'reinhard',
  'mobius',
  'clip',
  'linear',
  'gamma',
] as const;
export type ToneMapCurve = (typeof TONE_MAP_CURVES)[number];
export const COLOUR_SPACES = ['off', 'bt709', 'smpte170m', 'bt2020ncl', 'smpte240m'] as const;
export type ColourSpace = (typeof COLOUR_SPACES)[number];
export const SCOPE_OVERLAYS = ['off', 'histogram', 'waveform', 'vectorscope'] as const;
export type ScopeOverlay = (typeof SCOPE_OVERLAYS)[number];
export interface OverlayState {
  logoPath: string;
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  logoOpacity: number;
  marqueeText: string;
  marqueeScroll: boolean;
  marqueeFontSize: number;
  timecode: boolean;
  scope: ScopeOverlay;
}
export const DEFAULT_OVERLAY: OverlayState = {
  logoPath: '',
  logoPosition: 'bottom-right',
  logoOpacity: 0.8,
  marqueeText: '',
  marqueeScroll: true,
  marqueeFontSize: 28,
  timecode: false,
  scope: 'off',
};
export interface EffectsState {
  sharpen: number;
  blur: number;
  grain: number;
  sepia: number;
  invert: boolean;
  /** 0 = off, otherwise ELBG posterize levels 2..64. */
  posterize: number;
  /** 0 = off, otherwise luma threshold level 1..254 (§34). */
  threshold: number;
  chromaKeyEnabled: boolean;
  chromaKeyColour: string;
  chromaKeyTolerance: number;
  chromaKeyBlend: number;
  motionBlur: number;
  gradient: boolean;
  edgeDetect: boolean;
  emboss: boolean;
  water: boolean;
  mirror: boolean;
  kaleidoscope: boolean;
  psychedelic: boolean;
  puzzle: boolean;
  detelecine: boolean;
  /** 0 = source rate; otherwise fps conversion target. */
  frameRate: number;
  motionInterpolate: boolean;
  toneMap: ToneMapCurve;
  colourSpace: ColourSpace;
  overlay: OverlayState;
  /** Allowlisted extension filter preset chain (§25); '' = none. */
  customChain: string;
}
export const DEFAULT_EFFECTS: EffectsState = {
  sharpen: 0,
  blur: 0,
  grain: 0,
  sepia: 0,
  invert: false,
  posterize: 0,
  threshold: 0,
  chromaKeyEnabled: false,
  chromaKeyColour: '#00ff00',
  chromaKeyTolerance: 0.3,
  chromaKeyBlend: 0.1,
  motionBlur: 0,
  gradient: false,
  edgeDetect: false,
  emboss: false,
  water: false,
  mirror: false,
  kaleidoscope: false,
  psychedelic: false,
  puzzle: false,
  detelecine: false,
  frameRate: 0,
  motionInterpolate: false,
  toneMap: 'off',
  colourSpace: 'off',
  overlay: DEFAULT_OVERLAY,
  customChain: '',
};
export interface GraphStage {
  /** Filtergraph fragment consuming [in] and producing [out]. */
  graph: string;
}
// ------------------------------------------------------------- persistence

export type DisplayScope = 'global' | 'per-file';
export interface DisplayPrefsValue {
  display: DisplayState;
  effects: EffectsState;
  adjustments: {
    brightness: number;
    contrast: number;
    saturation: number;
    gamma: number;
    hue: number;
  };
  deinterlace: DeinterlaceMode;
}
export const DEFAULT_DISPLAY_PREFS_VALUE: DisplayPrefsValue = {
  display: DEFAULT_DISPLAY,
  effects: DEFAULT_EFFECTS,
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  deinterlace: 'off',
};
export interface DisplayPrefs {
  scope: DisplayScope;
  global: DisplayPrefsValue;
  perFile: Record<string, DisplayPrefsValue>;
}
export const DEFAULT_DISPLAY_PREFS: DisplayPrefs = {
  scope: 'global',
  global: DEFAULT_DISPLAY_PREFS_VALUE,
  perFile: {},
};
/** Window behaviour settings (§9), persisted alongside display prefs. */
export interface WindowPrefs {
  pauseWhenHidden: boolean;
  backgroundPlayback: boolean;
  wakeLock: boolean;
  minimal: boolean;
  miniPlayer: boolean;
  cursorAutoHide: boolean;
}
export const DEFAULT_WINDOW_PREFS: WindowPrefs = {
  pauseWhenHidden: false,
  backgroundPlayback: true,
  wakeLock: true,
  minimal: false,
  miniPlayer: false,
  cursorAutoHide: true,
};
