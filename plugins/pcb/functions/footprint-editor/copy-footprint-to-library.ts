import type { EditableFootprint } from './footprint-editor-types';

export function copyFootprintToLibrary(
  footprint: EditableFootprint,
  library: string,
): EditableFootprint {
  return { ...footprint, library, libId: `${library}:${footprint.name}` };
}
