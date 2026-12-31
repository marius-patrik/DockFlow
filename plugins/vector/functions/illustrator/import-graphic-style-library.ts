import { cloneAppearance } from './clone-appearance';
import { type GraphicStyle, newId, type VectorDocument } from './model';

export function importGraphicStyleLibrary(doc: VectorDocument, json: string): VectorDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Graphic style library is not valid JSON');
  }
  const record = parsed as { format?: unknown; name?: unknown; styles?: unknown };
  if (record.format !== 'dockflow-graphic-styles' || !Array.isArray(record.styles)) {
    throw new Error('Not a dockflow-graphic-styles library file');
  }
  const library = typeof record.name === 'string' ? record.name : 'Imported';
  const styles: GraphicStyle[] = [];
  for (const raw of record.styles.slice(0, 512)) {
    const style = raw as Partial<GraphicStyle>;
    if (typeof style.name !== 'string' || !style.appearance?.items) continue;
    styles.push({
      id: newId('style'),
      name: style.name.slice(0, 200),
      library,
      applyScope: style.applyScope === 'add' ? 'add' : 'replace',
      appearance: cloneAppearance(style.appearance),
    });
  }
  if (styles.length === 0) throw new Error('Library contains no graphic styles');
  return { ...doc, graphicStyles: [...doc.graphicStyles, ...styles] };
}
