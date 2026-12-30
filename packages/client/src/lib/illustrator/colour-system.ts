/** Colour system depth (slice 21, parity §8): colour definition in
 * every mode, swatch libraries/groups/tints/registration, Colour
 * Guide variations, Recolor Artwork and Edit Colours. Pure functions
 * shared by the panel and the server router (auto-MCP). */

export type { VariationKind } from './colour-system/part-01';
/** Split into declaration parts under ./colour-system/ so no single file is a god-file. */
export {
  addSwatchesToGroup,
  COLOR_MODES,
  colorValues,
  colourVariations,
  createColorGroup,
  createTintSwatch,
  defineColor,
  deleteColorGroup,
  duplicateSwatch,
  ensureRegistrationAndNone,
  exportSwatchLibrary,
  gamutWarning,
  importAcbSwatchLibrary,
  importAcoSwatchLibrary,
  importAseSwatchLibrary,
  importColourBookEntries,
  importSwatchLibrary,
  labInGamut,
  labToHex,
  limitToSwatches,
  mergeSwatches,
  openSwatchLibrary,
  renameColorGroup,
  resolveSwatchColor,
  SWATCH_LIBRARIES,
  setGroupHarmony,
  setPersistentLibrary,
  setSwatchOptions,
  sortSwatches,
  webSafeHex,
} from './colour-system/part-01';

export {
  convertColors,
  editColors,
  randomiseColors,
  recolorAssign,
  reduceColors,
} from './colour-system/part-02';
