import type { VectorDocument } from './model';

export function setGraphicStyleOptions(
  doc: VectorDocument,
  styleId: string,
  options: { name?: string; applyScope?: 'replace' | 'add' },
): VectorDocument {
  return {
    ...doc,
    graphicStyles: doc.graphicStyles.map((style) =>
      style.id === styleId
        ? {
            ...style,
            name: options.name?.trim() || style.name,
            applyScope: options.applyScope ?? style.applyScope,
          }
        : style,
    ),
  };
}
