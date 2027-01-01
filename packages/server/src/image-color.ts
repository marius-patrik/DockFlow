/**
 * Image slice 5: colour + print (.agents/requirements/photoshop-editor.md §8 slice 5).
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
 * for the built-in RGB spaces; binary ICC authoring/conversion (RGB matrix,
 * CMYK/gray LUT profiles) lives in `image-icc.ts` over the pure lib in
 * `packages/client/src/lib/image-colour/`. Arbitrary third-party .icc
 * files are preserved by name and refuse conversion by name.
 */

export type {
  BitDepth,
  ColorMode,
  DuotoneInk,
  ProofSetup,
  WorkingProfile,
} from './image-color/part-01';
/** Split into declaration parts under ./image-color/ so no single file is a god-file. */
export {
  assignProfile,
  cmykToRgb,
  colorReadout,
  convertColorMode,
  convertDocPixels,
  convertPixelProfile,
  convertToProfile,
  labToRgb,
  proofPreview,
  rgbToCmyk,
  rgbToLab,
} from './image-color/part-01';

export {
  exportPdf,
  histogram,
  runAction,
  saveForWeb,
  separations,
} from './image-color/part-02';
