import { parsePrettyLibrary } from '../library-files';
import { editableFromDef } from './editable-from-def';
import type { EditableFootprint } from './footprint-editor-types';

export function importFootprintLibrary(
  files: Array<{ path: string; text: string }>,
  library = 'User',
): { footprints: EditableFootprint[]; errors: Array<{ path: string; message: string }> } {
  const result = parsePrettyLibrary(files);
  return {
    footprints: result.footprints.map((def) => editableFromDef(def, library)),
    errors: result.errors,
  };
}
