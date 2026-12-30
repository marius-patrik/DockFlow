import type { BlenderInput } from '../scene-types';
import { asRecord } from './as-record';

/** Parse + validate an exported keymap. Throws with a plain reason. */
export function parseKeymap(source: string): Partial<BlenderInput> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error('Keymap import is not valid JSON');
  }
  const record = asRecord(parsed);
  if (record.format !== 'dockflow-blender-keymap' || !Array.isArray(record.bindings)) {
    throw new Error('Keymap import needs format dockflow-blender-keymap with bindings');
  }
  return record as Partial<BlenderInput>;
}
