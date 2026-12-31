import type { TemplateDef } from './lifecycle-templates';
import { newId, normalizeDocument, type VectorDocument } from './model';

/** Save the current document as a user template (.ait equivalent). */
export function makeUserTemplate(
  doc: VectorDocument,
  name: string,
  category = 'My templates',
): TemplateDef {
  const document = normalizeDocument(structuredClone(doc));
  document.name = name.slice(0, 200) || 'Template';
  const colors = [...new Set(document.swatches.slice(0, 3).map((s) => s.color))];
  const board = document.artboards[0];
  return {
    id: newId('template'),
    name: document.name,
    category,
    builtin: false,
    preview: {
      colors: colors.length ? colors : ['#cccccc'],
      aspect: board ? board.width / board.height : 1,
      label: `${category} · ${document.name}`,
    },
    document,
  };
}
