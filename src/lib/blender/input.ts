/** Keyboard, mouse & input engine (slice 38, §20): pure, shared.
 * Keymap presets + binding catalogue, chord algebra, resolution
 * with panel-focus scoping, conflict detection against the Dockflow
 * shell catalogue, modal keymaps, input preferences, numeric field
 * expressions, drag-scrub maths and colour-field conversions.
 * Mutations run server-side via blender.inputOperator. */

export type { InputConflict, NumericExpressionResult } from './input/part-01';
/** Split into declaration parts under ./input/ so no single file is a god-file. */
export {
  defaultInput,
  displayChord,
  effectiveChord,
  emulateMouse,
  emulateNumpad,
  exportKeymap,
  INPUT_CATALOGUE,
  inputConflicts,
  normalizeChord,
  normalizeHex,
  normalizeInput,
  parseKeymap,
  resolveChord,
  searchBindings,
} from './input/part-01';
export type { ColorReadout } from './input/part-02';
export {
  colorReadout,
  evaluateNumericExpression,
  hexToRgb,
  hsvToHex,
  inputReadout,
  resetScrubValue,
  rgbToHex,
  scrubValue,
} from './input/part-02';
