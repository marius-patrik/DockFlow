import { validateFilterChain } from './validate-filter-chain';
import {
  COLOUR_SPACES,
  type ColourSpace,
  DEFAULT_OVERLAY,
  type EffectsState,
  SCOPE_OVERLAYS,
  TONE_MAP_CURVES,
  type ToneMapCurve,
} from './video-display';
import { clamp } from './video-display-clamp';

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
