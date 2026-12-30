import { GRAPHIC_STYLE_LIBRARIES } from './appearance-stack';
import { newId, type VectorDocument } from './model';

/** Open a built-in library set into the document (fresh ids, deduped). */
export function openGraphicStyleLibrary(doc: VectorDocument, name: string): VectorDocument {
  const library = GRAPHIC_STYLE_LIBRARIES.find((entry) => entry.name === name);
  if (!library) return doc;
  const existing = new Set(doc.graphicStyles.map((style) => style.name));
  const added = library.styles
    .filter((style) => !existing.has(style.name))
    .map((style) => ({ ...structuredClone(style), id: newId('style'), builtin: undefined }));
  return { ...doc, graphicStyles: [...doc.graphicStyles, ...added] };
}
