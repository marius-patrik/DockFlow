import { parseFootprint } from '../library-files';
import { editableFromDef } from './editable-from-def';
import type { EditableFootprint } from './footprint-editor-types';

export function importFootprint(text: string, library = 'User'): EditableFootprint {
  return editableFromDef(parseFootprint(text), library);
}
