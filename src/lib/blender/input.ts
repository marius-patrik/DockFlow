/** Keyboard, mouse & input engine (slice 38, §20): pure, shared.
 * Keymap presets + binding catalogue, chord algebra, resolution
 * with panel-focus scoping, conflict detection against the Dockflow
 * shell catalogue, modal keymaps, input preferences, numeric field
 * expressions, drag-scrub maths and colour-field conversions.
 * Mutations run server-side via blender.inputOperator. */

/** Split into declaration parts under ./input/ so no single file is a god-file. */
export {
  defaultInput,
  displayChord,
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

export {
  colorReadout,
  evaluateNumericExpression,
  hsvToHex,
  inputReadout,
  resetScrubValue,
  scrubValue,
} from './input/part-02';
