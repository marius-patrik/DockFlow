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

import { thresholdFilter } from './threshold-filter';
import { validateFilterChain } from './video-extensions';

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

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function parseAspectRatio(text: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (match) {
    const ratio = Number(match[1]) / Number(match[2]);
    return ratio > 0.1 && ratio < 10 ? ratio : null;
  }
  const plain = Number(text);
  return Number.isFinite(plain) && plain > 0.1 && plain < 10 ? plain : null;
}

export function aspectValue(preset: AspectPreset, custom: number): number | null {
  if (preset === 'default') return null;
  if (preset === 'custom') return clamp(custom, 0.1, 10, 16 / 9);
  return parseAspectRatio(preset);
}

export function cropValue(preset: CropPreset, custom: number): number | null {
  if (preset === 'none') return null;
  if (preset === 'custom') return clamp(custom, 0.1, 10, 16 / 9);
  return parseAspectRatio(preset);
}

export function normalizeCropRect(rect: CropRect | null | undefined): CropRect | null {
  if (!rect) return null;
  const width = clamp(rect.width, 0.05, 1, 1);
  const height = clamp(rect.height, 0.05, 1, 1);
  if (width >= 0.999 && height >= 0.999) return null;
  return {
    x: clamp(rect.x, 0, 1 - width, 0),
    y: clamp(rect.y, 0, 1 - height, 0),
    width,
    height,
  };
}

export function normalizeDisplay(input: Partial<DisplayState> | null | undefined): DisplayState {
  const raw = input ?? {};
  const rotation = [0, 90, 180, 270].includes(raw.rotation ?? 0)
    ? (raw.rotation as DisplayState['rotation'])
    : 0;
  return {
    aspect: ASPECT_PRESETS.includes(raw.aspect as AspectPreset)
      ? (raw.aspect as AspectPreset)
      : 'default',
    customAspect: clamp(raw.customAspect ?? 16 / 9, 0.1, 10, 16 / 9),
    crop: CROP_PRESETS.includes(raw.crop as CropPreset) ? (raw.crop as CropPreset) : 'none',
    customCrop: clamp(raw.customCrop ?? 16 / 9, 0.1, 10, 16 / 9),
    cropRect: normalizeCropRect(raw.cropRect),
    fit: FIT_MODES.includes(raw.fit as FitMode) ? (raw.fit as FitMode) : 'fit',
    zoom: clamp(raw.zoom ?? 1, 0.25, 8, 1),
    panX: clamp(raw.panX ?? 0, -1, 1, 0),
    panY: clamp(raw.panY ?? 0, -1, 1, 0),
    rotation,
    flipHorizontal: Boolean(raw.flipHorizontal),
    flipVertical: Boolean(raw.flipVertical),
  };
}

export function cycleAspect(state: DisplayState): DisplayState {
  const index = ASPECT_PRESETS.indexOf(state.aspect);
  const next = ASPECT_PRESETS[(index + 1) % ASPECT_PRESETS.length] ?? 'default';
  return { ...state, aspect: next };
}

export function cycleCrop(state: DisplayState): DisplayState {
  const index = CROP_PRESETS.indexOf(state.crop);
  const next = CROP_PRESETS[(index + 1) % CROP_PRESETS.length] ?? 'none';
  return { ...state, crop: next, cropRect: null };
}

export function stepZoom(state: DisplayState, direction: 1 | -1): DisplayState {
  const stops = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];
  const current = stops.reduce(
    (best, stop) => (Math.abs(stop - state.zoom) < Math.abs(best - state.zoom) ? stop : best),
    1,
  );
  const index = Math.min(stops.length - 1, Math.max(0, stops.indexOf(current) + direction));
  return { ...state, zoom: stops[index] ?? 1 };
}

/**
 * Scale that makes a native-aspect frame fill a crop-aspect window:
 * cropping a 4:3 frame to 16:9 keeps full width and discards height,
 * so the frame scales by native/crop vertically relative to fit.
 */
export function cropScale(nativeAspect: number, targetAspect: number): number {
  if (!(nativeAspect > 0) || !(targetAspect > 0)) return 1;
  return Math.max(nativeAspect / targetAspect, targetAspect / nativeAspect);
}

export interface DisplayStyle {
  objectFit: 'contain' | 'cover' | 'fill' | 'none';
  transform: string;
}

/** CSS for the playback surface; geometry applies live, no restart. */
export function displayStyle(state: DisplayState, nativeAspect: number | null): DisplayStyle {
  const objectFit =
    state.fit === 'fill'
      ? 'cover'
      : state.fit === 'stretch'
        ? 'fill'
        : state.fit === 'original'
          ? 'none'
          : 'contain';
  let scaleX = state.zoom;
  let scaleY = state.zoom;
  const native = nativeAspect && nativeAspect > 0 ? nativeAspect : 16 / 9;
  const aspect = aspectValue(state.aspect, state.customAspect);
  if (aspect) {
    // Area-preserving squeeze/stretch to the requested display aspect.
    scaleX *= Math.sqrt(aspect / native);
    scaleY *= Math.sqrt(native / aspect);
  }
  const crop = cropValue(state.crop, state.customCrop);
  if (crop && !state.cropRect) {
    const factor = cropScale(native, crop);
    scaleX *= factor;
    scaleY *= factor;
  }
  let translateX = state.panX * 50;
  let translateY = state.panY * 50;
  if (state.cropRect) {
    const rect = state.cropRect;
    scaleX /= rect.width;
    scaleY /= rect.height;
    translateX += (0.5 - (rect.x + rect.width / 2)) * 100 * (state.zoom / rect.width) * rect.width;
    translateY +=
      (0.5 - (rect.y + rect.height / 2)) * 100 * (state.zoom / rect.height) * rect.height;
  }
  if (state.flipHorizontal) scaleX = -scaleX;
  if (state.flipVertical) scaleY = -scaleY;
  const parts = [
    `translate(${translateX.toFixed(3)}%, ${translateY.toFixed(3)}%)`,
    state.rotation ? `rotate(${state.rotation}deg)` : '',
    `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`,
  ].filter(Boolean);
  return { objectFit, transform: parts.join(' ') };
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

/**
 * VLC deinterlace mode -> ffmpeg filter. blend/linear/mean/x/phosphor
 * are the closest ffmpeg equivalents (kerndeint threshold variants,
 * field averaging via tmix, lagfun phosphor decay); bob doubles the
 * frame rate like VLC. Documented as equivalents, not bit-identical.
 */
export function deinterlaceFilter(mode: DeinterlaceMode): string | null {
  switch (mode) {
    case 'off':
      return null;
    case 'blend':
      return 'yadif=mode=send_frame:parity=auto:deint=all,tmix=frames=2';
    case 'bob':
      return 'yadif=mode=send_field:parity=auto:deint=all';
    case 'discard':
      return 'field=top';
    case 'linear':
      return 'kerndeint=thresh=0:map=0:order=0:sharp=0:twoway=0';
    case 'mean':
      return 'kerndeint=thresh=10:map=0:order=0:sharp=1:twoway=1';
    case 'x':
      return 'kerndeint=thresh=10:map=1:order=0:sharp=1:twoway=1';
    case 'yadif':
      return 'yadif=mode=send_frame:parity=auto:deint=all';
    case 'bwdif':
      return 'bwdif=mode=send_frame:parity=auto:deint=all';
    case 'w3fdif':
      return 'w3fdif=mode=send_frame:parity=auto:deint=all';
    case 'phosphor':
      return 'yadif=mode=send_field:parity=auto:deint=all,lagfun=decay=0.92';
  }
}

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

export function normalizeEffects(input: Partial<EffectsState> | null | undefined): EffectsState {
  const raw = input ?? {};
  const overlay = { ...DEFAULT_OVERLAY, ...(raw.overlay ?? {}) };
  return {
    sharpen: clamp(raw.sharpen ?? 0, 0, 2, 0),
    blur: clamp(raw.blur ?? 0, 0, 20, 0),
    grain: clamp(raw.grain ?? 0, 0, 100, 0),
    sepia: clamp(raw.sepia ?? 0, 0, 1, 0),
    invert: Boolean(raw.invert),
    posterize: raw.posterize && raw.posterize >= 2 ? Math.round(clamp(raw.posterize, 2, 64, 0)) : 0,
    threshold: raw.threshold ? Math.round(clamp(raw.threshold, 1, 254, 0)) : 0,
    chromaKeyEnabled: Boolean(raw.chromaKeyEnabled),
    chromaKeyColour: /^#[0-9a-fA-F]{6}$/.test(raw.chromaKeyColour ?? '')
      ? (raw.chromaKeyColour as string)
      : '#00ff00',
    chromaKeyTolerance: clamp(raw.chromaKeyTolerance ?? 0.3, 0.01, 1, 0.3),
    chromaKeyBlend: clamp(raw.chromaKeyBlend ?? 0.1, 0, 1, 0.1),
    motionBlur: raw.motionBlur ? Math.round(clamp(raw.motionBlur, 2, 16, 0)) : 0,
    gradient: Boolean(raw.gradient),
    edgeDetect: Boolean(raw.edgeDetect),
    emboss: Boolean(raw.emboss),
    water: Boolean(raw.water),
    mirror: Boolean(raw.mirror),
    kaleidoscope: Boolean(raw.kaleidoscope),
    psychedelic: Boolean(raw.psychedelic),
    puzzle: Boolean(raw.puzzle),
    detelecine: Boolean(raw.detelecine),
    frameRate: raw.frameRate ? clamp(raw.frameRate, 1, 240, 0) : 0,
    motionInterpolate: Boolean(raw.motionInterpolate),
    toneMap: TONE_MAP_CURVES.includes(raw.toneMap as ToneMapCurve)
      ? (raw.toneMap as ToneMapCurve)
      : 'off',
    colourSpace: COLOUR_SPACES.includes(raw.colourSpace as ColourSpace)
      ? (raw.colourSpace as ColourSpace)
      : 'off',
    overlay: {
      logoPath: String(overlay.logoPath ?? '').slice(0, 1024),
      logoPosition: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'].includes(
        overlay.logoPosition,
      )
        ? overlay.logoPosition
        : 'bottom-right',
      logoOpacity: clamp(overlay.logoOpacity ?? 0.8, 0, 1, 0.8),
      marqueeText: String(overlay.marqueeText ?? '').slice(0, 200),
      marqueeScroll: Boolean(overlay.marqueeScroll),
      marqueeFontSize: Math.round(clamp(overlay.marqueeFontSize ?? 28, 10, 96, 28)),
      timecode: Boolean(overlay.timecode),
      scope: SCOPE_OVERLAYS.includes(overlay.scope) ? overlay.scope : 'off',
    },
    customChain: (() => {
      const checked = validateFilterChain(raw.customChain ?? '');
      return checked.ok ? checked.chain : '';
    })(),
  };
}

export function isDefaultEffects(state: EffectsState): boolean {
  return JSON.stringify(normalizeEffects(state)) === JSON.stringify(DEFAULT_EFFECTS);
}

const escapeDrawtext = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%');

/**
 * Single-input effect filters in application order. Graph effects
 * (mirror/kaleidoscope/puzzle/gradient/scopes/logo) are returned by
 * displayGraphStages because they need split/overlay stages.
 */
export function effectFilters(effects: EffectsState): string[] {
  const f: string[] = [];
  if (effects.detelecine) f.push('detelecine');
  if (effects.frameRate > 0) {
    f.push(
      effects.motionInterpolate
        ? `minterpolate=fps=${effects.frameRate}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`
        : `fps=${effects.frameRate}`,
    );
  }
  if (effects.toneMap !== 'off') {
    // Tag as PQ/BT.2020 first so zscale has a path; for genuine HDR
    // sources the tags already match, for SDR this is the documented
    // inverse-status approximation (curve still applies).
    f.push(
      'setparams=range=limited:color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc',
      'zscale=t=linear:npl=100',
      'format=gbrpf32le',
      'zscale=p=bt709',
      `tonemap=tonemap=${effects.toneMap}:desat=0`,
      'zscale=t=bt709:m=bt709:r=tv',
      'format=yuv420p',
    );
  }
  if (effects.colourSpace !== 'off') {
    f.push(
      'setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
      `colorspace=all=${effects.colourSpace}:range=tv`,
    );
  }
  if (effects.chromaKeyEnabled) {
    const colour = `0x${effects.chromaKeyColour.slice(1)}`;
    f.push(
      `chromakey=color=${colour}:similarity=${effects.chromaKeyTolerance}:blend=${effects.chromaKeyBlend}`,
      'format=yuv420p',
    );
  }
  if (effects.water) {
    const shift = 'X+8*sin(Y/12+T*2)';
    f.push(`geq=r='r(${shift},Y)':g='g(${shift},Y)':b='b(${shift},Y)'`);
  }
  if (effects.motionBlur >= 2) f.push(`tmix=frames=${effects.motionBlur}`);
  if (effects.blur > 0) f.push(`gblur=sigma=${effects.blur}`);
  if (effects.sharpen > 0) f.push(`unsharp=5:5:${effects.sharpen}:5:5:0`);
  if (effects.sepia > 0) {
    const s = effects.sepia;
    const mix = (sepia: number[], identity: number[]) =>
      sepia
        .map((value, i) => ((identity[i] ?? 0) + (value - (identity[i] ?? 0)) * s).toFixed(3))
        .join(':');
    f.push(
      `colorchannelmixer=${mix([0.393, 0.769, 0.189], [1, 0, 0])}:0:${mix([0.349, 0.686, 0.168], [0, 1, 0])}:0:${mix([0.272, 0.534, 0.131], [0, 0, 1])}`,
    );
  }
  if (effects.posterize >= 2) f.push(`elbg=l=${effects.posterize}`);
  const threshold = thresholdFilter(effects.threshold);
  if (threshold) f.push(threshold);
  if (effects.edgeDetect) f.push('edgedetect=mode=colormix');
  if (effects.emboss) {
    const kernel = '-2 -1 0 -1 1 1 0 1 2';
    f.push(`convolution=${kernel}:${kernel}:${kernel}:${kernel}`);
  }
  if (effects.psychedelic) f.push("hue=h='t*60':s=1.5");
  if (effects.invert) f.push('negate');
  if (effects.grain > 0) f.push(`noise=alls=${Math.round(effects.grain)}:allf=t`);
  const custom = validateFilterChain(effects.customChain ?? '');
  if (custom.ok) f.push(custom.chain);
  const overlay = effects.overlay;
  if (overlay.marqueeText) {
    const x = overlay.marqueeScroll ? 'w-mod(t*120\\,w+tw)' : '(w-tw)/2';
    f.push(
      `drawtext=text='${escapeDrawtext(overlay.marqueeText)}':fontsize=${overlay.marqueeFontSize}:fontcolor=white:borderw=2:x='${x}':y=h-th-24`,
    );
  }
  if (overlay.timecode) {
    f.push(
      "drawtext=text='%{pts\\:hms}':fontsize=28:fontcolor=white:box=1:boxcolor=black@0.5:x=16:y=16",
    );
  }
  return f;
}

export interface GraphStage {
  /** Filtergraph fragment consuming [in] and producing [out]. */
  graph: string;
}

/** Multi-input stages (split/overlay) applied after effectFilters. */
export function displayGraphStages(
  effects: EffectsState,
  logoAbsPath: string | null,
): GraphStage[] {
  const stages: GraphStage[] = [];
  if (effects.mirror) {
    stages.push({
      graph: '[in]crop=iw/2:ih:0:0,split[mirA][mirB];[mirB]hflip[mirC];[mirA][mirC]hstack[out]',
    });
  }
  if (effects.kaleidoscope) {
    stages.push({
      graph:
        '[in]crop=iw/2:ih/2:0:0,split=4[kA][kB][kC][kD];[kB]hflip[kE];[kC]vflip[kF];[kD]hflip,vflip[kG];[kA][kE]hstack[kTop];[kF][kG]hstack[kBot];[kTop][kBot]vstack[out]',
    });
  }
  if (effects.puzzle) {
    // 3x3 tile shuffle (deterministic permutation, VLC puzzle homage).
    const tiles = [4, 0, 8, 2, 6, 1, 7, 3, 5];
    const splits = tiles.map((_, i) => `[pz${i}]`).join('');
    const crops = tiles
      .map((tile, i) => {
        const col = tile % 3;
        const row = Math.floor(tile / 3);
        return `[pz${i}]crop=iw/3:ih/3:iw*${col}/3:ih*${row}/3[pzt${i}]`;
      })
      .join(';');
    stages.push({
      graph: `[in]split=9${splits};${crops};[pzt0][pzt1][pzt2]hstack=inputs=3[pzr0];[pzt3][pzt4][pzt5]hstack=inputs=3[pzr1];[pzt6][pzt7][pzt8]hstack=inputs=3[pzr2];[pzr0][pzr1][pzr2]vstack=inputs=3[out]`,
    });
  }
  if (effects.gradient) {
    stages.push({
      graph:
        '[in]split[grBase][grRef];gradients=s=64x64:c0=0xff5a00:c1=0x0044ff:speed=0.01[grGrad];[grGrad][grRef]scale2ref[grScaled][grRefOut];[grRefOut]nullsink;[grBase][grScaled]blend=all_mode=overlay:all_opacity=0.35[out]',
    });
  }
  const scope = effects.overlay.scope;
  if (scope !== 'off') {
    const scopeFilter =
      scope === 'histogram'
        ? 'histogram=display_mode=stack,scale=320:120'
        : scope === 'waveform'
          ? 'waveform=display=overlay:scale=ire,scale=320:120'
          : 'vectorscope=m=color2,scale=160:160';
    stages.push({
      graph: `[in]split[scBase][scSrc];[scSrc]${scopeFilter}[scScope];[scBase][scScope]overlay=12:12[out]`,
    });
  }
  if (logoAbsPath) {
    const esc = logoAbsPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
    const position = {
      'top-left': '16:16',
      'top-right': 'main_w-overlay_w-16:16',
      'bottom-left': '16:main_h-overlay_h-16',
      'bottom-right': 'main_w-overlay_w-16:main_h-overlay_h-16',
      center: '(main_w-overlay_w)/2:(main_h-overlay_h)/2',
    }[effects.overlay.logoPosition];
    stages.push({
      graph: `movie='${esc}',format=rgba,colorchannelmixer=aa=${effects.overlay.logoOpacity}[logo];[in][logo]overlay=${position}:shortest=0[out]`,
    });
  }
  return stages;
}

/** Geometry as ffmpeg filters for snapshot stills (crop/rotate/flip). */
export function geometryFilters(state: DisplayState): string[] {
  const f: string[] = [];
  if (state.cropRect) {
    const rect = state.cropRect;
    f.push(
      `crop=iw*${rect.width.toFixed(4)}:ih*${rect.height.toFixed(4)}:iw*${rect.x.toFixed(4)}:ih*${rect.y.toFixed(4)}`,
    );
  } else {
    const crop = cropValue(state.crop, state.customCrop);
    if (crop) {
      f.push(`crop='min(iw,ih*${crop.toFixed(4)})':'min(ih,iw/${crop.toFixed(4)})'`);
    }
  }
  if (state.rotation === 90) f.push('transpose=1');
  if (state.rotation === 180) f.push('hflip', 'vflip');
  if (state.rotation === 270) f.push('transpose=2');
  if (state.flipHorizontal) f.push('hflip');
  if (state.flipVertical) f.push('vflip');
  const aspect = aspectValue(state.aspect, state.customAspect);
  if (aspect) f.push(`setdar=${aspect.toFixed(4)}`);
  return f;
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

function normalizePrefsValue(value: Partial<DisplayPrefsValue> | undefined): DisplayPrefsValue {
  return {
    display: normalizeDisplay(value?.display),
    effects: normalizeEffects(value?.effects),
    adjustments: { ...DEFAULT_DISPLAY_PREFS_VALUE.adjustments, ...(value?.adjustments ?? {}) },
    deinterlace: DEINTERLACE_MODES.includes(value?.deinterlace as DeinterlaceMode)
      ? (value?.deinterlace as DeinterlaceMode)
      : 'off',
  };
}

export function parseDisplayPrefs(raw: string | null): DisplayPrefs {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<DisplayPrefs> | null;
    if (!parsed) return DEFAULT_DISPLAY_PREFS;
    const perFile: DisplayPrefs['perFile'] = {};
    for (const [key, value] of Object.entries(parsed.perFile ?? {}).slice(0, 200)) {
      perFile[key] = normalizePrefsValue(value);
    }
    return {
      scope: parsed.scope === 'per-file' ? 'per-file' : 'global',
      global: normalizePrefsValue(parsed.global),
      perFile,
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

export function resolveDisplayPrefs(prefs: DisplayPrefs, path: string): DisplayPrefsValue {
  if (prefs.scope === 'per-file' && path && prefs.perFile[path])
    return prefs.perFile[path] ?? prefs.global;
  return prefs.global;
}

export function storeDisplayPrefs(
  prefs: DisplayPrefs,
  path: string,
  value: DisplayPrefsValue,
): DisplayPrefs {
  if (prefs.scope === 'per-file' && path) {
    return { ...prefs, perFile: { ...prefs.perFile, [path]: value } };
  }
  return { ...prefs, global: value };
}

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

export function parseWindowPrefs(raw: string | null): WindowPrefs {
  try {
    return { ...DEFAULT_WINDOW_PREFS, ...(JSON.parse(raw ?? '{}') as object) };
  } catch {
    return DEFAULT_WINDOW_PREFS;
  }
}

/** Double-tap seek zone: left third rewinds, right third forwards. */
export function doubleTapSeekSeconds(xFraction: number): number {
  if (xFraction < 1 / 3) return -10;
  if (xFraction > 2 / 3) return 10;
  return 0;
}

/** Swipe classification for touch controls (volume vs brightness). */
export function swipeAction(
  dx: number,
  dy: number,
  xFraction: number,
): { kind: 'volume' | 'brightness' | 'scrub' | 'none'; delta: number } {
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 24) return { kind: 'scrub', delta: dx / 10 };
  if (Math.abs(dy) > 24)
    return { kind: xFraction < 0.5 ? 'brightness' : 'volume', delta: -dy / 200 };
  return { kind: 'none', delta: 0 };
}
