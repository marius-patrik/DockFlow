/** Keyboard, mouse & input engine (slice 38, §20): pure, shared.
 * Keymap presets + binding catalogue, chord algebra, resolution
 * with panel-focus scoping, conflict detection against the Dockflow
 * shell catalogue, modal keymaps, input preferences, numeric field
 * expressions, drag-scrub maths and colour-field conversions.
 * Mutations run server-side via blender.inputOperator. */

/** Split into declaration parts under ./input/ so no single file is a god-file. */
export {
  INPUT_CATALOGUE,
  normalizeChord,
  emulateNumpad,
  emulateMouse,
  displayChord,
  defaultInput,
  normalizeHex,
  normalizeInput,
  effectiveChord,
  resolveChord,
  inputConflicts,
  searchBindings,
  exportKeymap,
  parseKeymap,
} from './input/part-01';
export type { InputConflict, NumericExpressionResult } from './input/part-01';
export {
  evaluateNumericExpression,
  scrubValue,
  resetScrubValue,
  hexToRgb,
  rgbToHex,
  colorReadout,
  hsvToHex,
  inputReadout,
} from './input/part-02';
export type { ColorReadout } from './input/part-02';
