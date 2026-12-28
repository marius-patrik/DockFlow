/**
 * Image slice 5: colour + print (docs/plans/photoshop-editor.md §8 slice 5).
 * Colour modes, working-space assign/convert, soft proof + gamut warning,
 * histogram, CMYK separations + ink limits, Save for Web, print PDF with
 * marks, and recorded-action / batch execution. All server-side, no new
 * dependencies (sharp + pdf-lib already in the stack).
 *
 * Honest scope: the document backing store stays RGBA8 layer PNGs. A mode
 * conversion therefore converts the pixels (flattened by default, exactly
 * like Photoshop forces for Bitmap/Indexed/Duotone) and records the mode,
 * palette and inks on the document; CMYK/Lab pixels are stored as their
 * RGB preview round-trip. Working-space conversion is a real primaries /
 * white-point / gamma matrix conversion through CIE XYZ (Bradford adapted)
 * for the built-in RGB spaces — it is not a binary ICC profile engine, so
 * arbitrary .icc files and true CMYK ICC separation remain later work.
 */

export type {
  BitDepth,
  ColorMode,
  DuotoneInk,
  ModeOptions,
  ProofSetup,
  RenderingIntent,
  WorkingProfile,
} from './image-color/part-01';
/** Split into declaration parts under ./image-color/ so no single file is a god-file. */
export {
  adaptivePalette,
  assignProfile,
  cmykToRgb,
  colorReadout,
  convertColorMode,
  convertModeRaw,
  convertPixelProfile,
  convertToProfile,
  labToRgb,
  luminance,
  proofPreview,
  rgbToCmyk,
  rgbToHsb,
  rgbToLab,
} from './image-color/part-01';
export type { ActionStep, SaveForWebOptions } from './image-color/part-02';
export { exportPdf, histogram, runAction, saveForWeb, separations } from './image-color/part-02';
