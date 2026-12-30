import { normalizeChord } from './normalize-chord';

/** Emulate 3-button mouse: Alt+LMB acts as MMB (orbit), keeping
 * other modifiers. Returns the effective chord. */
export function emulateMouse(chord: string, enabled: boolean): string {
  if (!enabled || !chord.endsWith('LMB') || !chord.split('+').includes('Alt')) return chord;
  const parts = chord.split('+').filter((part) => part !== 'Alt' && part !== 'LMB');
  return normalizeChord([...parts, 'MMB'].join('+'));
}
