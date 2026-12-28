/** Colour system depth (slice 21, parity §8): colour definition in
 * every mode, swatch libraries/groups/tints/registration, Colour
 * Guide variations, Recolor Artwork and Edit Colours. Pure functions
 * shared by the panel and the server router (auto-MCP). */

/** Split into declaration parts under ./colour-system/ so no single file is a god-file. */
export {
  COLOR_MODES,
  labToHex,
  labInGamut,
  webSafeHex,
  defineColor,
  colorValues,
  gamutWarning,
  sortSwatches,
  resolveSwatchColor,
  duplicateSwatch,
  mergeSwatches,
  setSwatchOptions,
  createTintSwatch,
  ensureRegistrationAndNone,
  SWATCH_LIBRARIES,
  openSwatchLibrary,
  exportSwatchLibrary,
  importSwatchLibrary,
  setPersistentLibrary,
  createColorGroup,
  renameColorGroup,
  deleteColorGroup,
  addSwatchesToGroup,
  regenerateHarmonyGroup,
  setGroupHarmony,
  colourVariations,
  limitToSwatches,
} from './colour-system/part-01';
export type {
  SwatchOptionsPatch,
  SwatchLibrary,
  VariationKind,
  RecolorAssignOptions,
} from './colour-system/part-01';
export {
  recolorAssign,
  reduceColors,
  convertColors,
  randomiseColors,
  editColors,
} from './colour-system/part-02';
export type { EditColorsOp } from './colour-system/part-02';
