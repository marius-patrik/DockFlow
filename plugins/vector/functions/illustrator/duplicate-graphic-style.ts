import { allGraphicStyles } from './all-graphic-styles';
import { newId, type VectorDocument } from './model';

export function duplicateGraphicStyle(doc: VectorDocument, styleId: string): VectorDocument {
  const style = allGraphicStyles(doc).find((entry) => entry.id === styleId);
  if (!style) return doc;
  return {
    ...doc,
    graphicStyles: [
      ...doc.graphicStyles,
      {
        ...structuredClone(style),
        id: newId('style'),
        name: `${style.name} copy`,
        builtin: undefined,
      },
    ],
  };
}
