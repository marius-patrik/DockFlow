/**
 * Image slice 35 (§50): pure adjustments & tone maths verifying the
 * §11 surface. RGB triples are 0–255 floats (exposure keeps HDR
 * headroom unclamped); callers own alpha. Formulas match the named
 * controls' documented semantics — Adobe's proprietary constants
 * (legacy brightness/contrast, vibrance weighting, shadows/
 * highlights radius blur) are modelled, not byte-identical.
 */

/** Split into declaration parts under ./tone-maths/ so no single file is a god-file. */
export {
  clamp255,
  mapRgb,
  luminance,
  brightnessContrastValue,
  levelsValue,
  levelsLut,
  histogram,
  autoLevelsEndpoints,
  eyedropperLevels,
  CURVE_PRESETS,
  evaluateCurve,
  curveLut,
  smoothDrawCurve,
  simplifyCurvePoints,
  exposureValue,
  rgbToHsl,
  hslToRgb,
  HUE_RANGE_CENTRES,
  hueRangeWeight,
  hueSaturation,
  colourize,
  vibrance,
  desaturate,
  colourBalance,
  BLACK_WHITE_PRESETS,
  blackWhite,
  photoFilter,
  channelMixer,
  selectiveColour,
  colourLookup,
  invertRgb,
  posterizeValue,
  thresholdValue,
  gradientMap,
} from './tone-maths/part-01';
export type {
  Rgb,
  LevelsParams,
  CurvePoint,
  Hsl,
  HueRange,
  HslShift,
  ColourBalanceParams,
  BlackWhiteWeights,
  MixerRow,
  SelectiveRange,
  GradientStop,
  ShadowsHighlightsParams,
} from './tone-maths/part-01';
export {
  shadowsHighlights,
  hdrToning,
  channelStats,
  matchColour,
  replaceColour,
  equalizeLut,
  autoAdjust,
  variationsStep,
  applyBlendValue,
  applyImage,
  CALCULATIONS_RESULTS,
  adjustmentLayerMix,
} from './tone-maths/part-02';
export type {
  HdrToningMethod,
  ChannelStats,
  VariationsDirection,
  ApplyBlendMode,
  ApplyImageParams,
  CalculationsResult,
} from './tone-maths/part-02';
