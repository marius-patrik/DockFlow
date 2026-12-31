import type { VectorDocument } from '../model';

export function exportSwatchLibrary(doc: VectorDocument, name = 'Swatch library'): string {
  return JSON.stringify(
    {
      format: 'dockflow-swatch-library',
      version: 1,
      name,
      swatches: doc.swatches.map((s) => ({
        name: s.name,
        color: s.color,
        kind: s.kind,
        global: s.global,
        colorMode: s.colorMode,
        values: s.values,
        alternate: s.alternate,
        group: s.group,
      })),
    },
    null,
    2,
  );
}
