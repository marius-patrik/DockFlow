import type { VectorDocument } from './model';

export function exportGraphicStyleLibrary(doc: VectorDocument, name?: string): string {
  const styles = name
    ? doc.graphicStyles.filter((style) => (style.library ?? 'Document') === name)
    : doc.graphicStyles;
  return JSON.stringify(
    { format: 'dockflow-graphic-styles', version: 1, name: name ?? 'Document', styles },
    null,
    2,
  );
}
