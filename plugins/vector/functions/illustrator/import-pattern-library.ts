import {
  newId,
  normalizePaint,
  type Paint,
  type PatternPaint,
  type Swatch,
  type VectorDocument,
} from './model';

export function importPatternLibrary(
  doc: VectorDocument,
  text: string,
): { document: VectorDocument; added: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Pattern library is not valid JSON');
  }
  const raw = parsed as { format?: string; patterns?: unknown[] };
  if (raw.format !== 'dockflow-pattern-library' || !Array.isArray(raw.patterns)) {
    throw new Error('Not a Dockflow pattern library');
  }
  const swatches: Swatch[] = [];
  for (const entry of raw.patterns.slice(0, 256)) {
    const e = entry as { name?: string; paint?: unknown };
    const paint = normalizePaint(e.paint);
    if (paint.type !== 'pattern') continue;
    const swatch = {
      id: newId('swatch'),
      name: typeof e.name === 'string' ? e.name : 'Pattern',
      color: '#808080',
      kind: 'pattern',
      global: true,
      paint: { ...paint, swatchId: undefined },
    } as Swatch;
    (swatch as { paint?: Paint }).paint = {
      ...(swatch as { paint: PatternPaint }).paint,
      swatchId: swatch.id,
    };
    swatches.push(swatch);
  }
  return { document: { ...doc, swatches: [...doc.swatches, ...swatches] }, added: swatches.length };
}
