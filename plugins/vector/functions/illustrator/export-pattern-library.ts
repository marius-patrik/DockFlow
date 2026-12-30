import type { PatternPaint, VectorDocument } from './model';

/** Save pattern swatches as a library file payload; open parses it. */
export function exportPatternLibrary(doc: VectorDocument, name = 'Pattern Library'): string {
  const patterns = doc.swatches
    .filter((s) => s.kind === 'pattern' && s.paint?.type === 'pattern')
    .map((s) => ({ name: s.name, paint: s.paint as PatternPaint }));
  return JSON.stringify(
    { format: 'dockflow-pattern-library', version: 1, name, patterns },
    null,
    2,
  );
}
