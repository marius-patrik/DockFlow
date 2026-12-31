/** Colour system depth (slice 21, parity §8): colour definition in
 * every mode, swatch libraries/groups/tints/registration, Colour
 * Guide variations, Recolor Artwork and Edit Colours. Pure functions
 * shared by the panel and the server router (auto-MCP). */

/** Split into declaration parts under ./colour-system/ so no single file is a god-file. */
export { addSwatchesToGroup } from './colour-system/add-swatches-to-group';
export { colorValues } from './colour-system/color-values';
export type { VariationKind } from './colour-system/colour-system-types';
export { COLOR_MODES, SWATCH_LIBRARIES } from './colour-system/colour-system-types';
export { colourVariations } from './colour-system/colour-variations';
export { convertColors } from './colour-system/convert-colors';
export { createColorGroup } from './colour-system/create-color-group';
export { createTintSwatch } from './colour-system/create-tint-swatch';
export { defineColor } from './colour-system/define-color';
export { deleteColorGroup } from './colour-system/delete-color-group';
export { duplicateSwatch } from './colour-system/duplicate-swatch';
export { editColors } from './colour-system/edit-colors';
export { ensureRegistrationAndNone } from './colour-system/ensure-registration-and-none';
export { exportSwatchLibrary } from './colour-system/export-swatch-library';
export { gamutWarning } from './colour-system/gamut-warning';
export { importAcbSwatchLibrary } from './colour-system/import-acb-swatch-library';
export { importAcoSwatchLibrary } from './colour-system/import-aco-swatch-library';
export { importAseSwatchLibrary } from './colour-system/import-ase-swatch-library';
export { importColourBookEntries } from './colour-system/import-colour-book-entries';
export { importSwatchLibrary } from './colour-system/import-swatch-library';
export { labInGamut } from './colour-system/lab-in-gamut';
export { labToHex } from './colour-system/lab-to-hex';
export { limitToSwatches } from './colour-system/limit-to-swatches';
export { mergeSwatches } from './colour-system/merge-swatches';
export { openSwatchLibrary } from './colour-system/open-swatch-library';
export { randomiseColors } from './colour-system/randomise-colors';
export { recolorAssign } from './colour-system/recolor-assign';
export { reduceColors } from './colour-system/reduce-colors';
export { renameColorGroup } from './colour-system/rename-color-group';
export { resolveSwatchColor } from './colour-system/resolve-swatch-color';
export { setGroupHarmony } from './colour-system/set-group-harmony';
export { setPersistentLibrary } from './colour-system/set-persistent-library';
export { setSwatchOptions } from './colour-system/set-swatch-options';
export { sortSwatches } from './colour-system/sort-swatches';
export { webSafeHex } from './colour-system/web-safe-hex';
