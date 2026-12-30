import type { BlenderInput } from '../scene-types';
import { emulateMouse } from './emulate-mouse';
import { emulateNumpad } from './emulate-numpad';
import { normalizeChord } from './normalize-chord';

/** Effective chord after numpad/mouse emulation preferences. */
export function effectiveChord(state: BlenderInput, chord: string): string {
  const normalized = normalizeChord(chord);
  if (!normalized) return '';
  return emulateMouse(
    emulateNumpad(normalized, state.preferences.numpadEmulation),
    state.preferences.emulateThreeButtonMouse,
  );
}
