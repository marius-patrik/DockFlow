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

/** Split into declaration parts under ./image-color/ so no single file is a god-file. */
export {
  luminance,
  rgbToCmyk,
  cmykToRgb,
  rgbToLab,
  labToRgb,
  rgbToHsb,
  colorReadout,
  convertPixelProfile,
  adaptivePalette,
  convertModeRaw,
  convertColorMode,
  assignProfile,
  convertToProfile,
  proofPreview,
} from './image-color/part-01';
export type {
  ColorMode,
  BitDepth,
  WorkingProfile,
  RenderingIntent,
  DuotoneInk,
  ProofSetup,
  ModeOptions,
} from './image-color/part-01';
export { histogram, separations, saveForWeb, exportPdf, runAction } from './image-color/part-02';
export type { SaveForWebOptions, ActionStep } from './image-color/part-02';
