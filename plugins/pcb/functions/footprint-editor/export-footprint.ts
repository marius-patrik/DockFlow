import { serializeFootprint } from '../library-files';
import { defFromEditable } from './def-from-editable';
import type { EditableFootprint } from './footprint-editor-types';

export function exportFootprint(footprint: EditableFootprint): string {
  return serializeFootprint(defFromEditable(footprint));
}
