/**
 * Image slice 35 (§50): pure adjustments & tone maths verifying the
 * §11 surface. RGB triples are 0–255 floats (exposure keeps HDR
 * headroom unclamped); callers own alpha. Formulas match the named
 * controls' documented semantics — Adobe's proprietary constants
 * (legacy brightness/contrast, vibrance weighting, shadows/
 * highlights radius blur) are modelled, not byte-identical.
 */

export type {
  BlackWhiteWeights,
  ColourBalanceParams,
  CurvePoint,
  GradientStop,
  Hsl,
  HslShift,
  HueRange,
  LevelsParams,
  MixerRow,
  Rgb,
  SelectiveRange,
  ShadowsHighlightsParams,
} from './tone-maths/part-01';
/** Split into declaration parts under ./tone-maths/ so no single file is a god-file. */
export {
  autoLevelsEndpoints,
  BLACK_WHITE_PRESETS,
  blackWhite,
  brightnessContrastValue,
  CURVE_PRESETS,
  channelMixer,
  clamp255,
  colourBalance,
  colourize,
  colourLookup,
  curveLut,
  desaturate,
  evaluateCurve,
  exposureValue,
  eyedropperLevels,
  gradientMap,
  HUE_RANGE_CENTRES,
  histogram,
  hslToRgb,
  hueRangeWeight,
  hueSaturation,
  invertRgb,
  levelsLut,
  levelsValue,
  luminance,
  mapRgb,
  photoFilter,
  posterizeValue,
  rgbToHsl,
  selectiveColour,
  simplifyCurvePoints,
  smoothDrawCurve,
  thresholdValue,
  vibrance,
} from './tone-maths/part-01';
export type {
  ApplyBlendMode,
  ApplyImageParams,
  CalculationsResult,
  ChannelStats,
  HdrToningMethod,
  VariationsDirection,
} from './tone-maths/part-02';
export {
  adjustmentLayerMix,
  applyBlendValue,
  applyImage,
  autoAdjust,
  CALCULATIONS_RESULTS,
  channelStats,
  equalizeLut,
  hdrToning,
  matchColour,
  replaceColour,
  shadowsHighlights,
  variationsStep,
} from './tone-maths/part-02';
