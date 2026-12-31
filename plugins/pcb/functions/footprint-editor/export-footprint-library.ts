import { serializePrettyLibrary } from '../library-files';
import { defFromEditable } from './def-from-editable';
import type { EditableFootprint } from './footprint-editor-types';

/** `.pretty` library export: one `.kicad_mod` file per footprint. */
export function exportFootprintLibrary(
  footprints: EditableFootprint[],
): Array<{ path: string; text: string }> {
  return serializePrettyLibrary(footprints.map(defFromEditable));
}
