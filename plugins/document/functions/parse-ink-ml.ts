import type { DocumentDrawing } from './draw';
import { normalizeDocumentDrawing } from './normalize-document-drawing';

const unesc = (value: string) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

/** Parse InkML (ours round-trips fully; foreign traces import as ink). */
export function parseInkMl(xml: string): DocumentDrawing {
  const drawingMeta = /<annotation type="dockflow-drawing">([\s\S]*?)<\/annotation>/.exec(xml);
  let base: Record<string, unknown> = {};
  if (drawingMeta) {
    try {
      base = JSON.parse(unesc(drawingMeta[1] ?? '')) as Record<string, unknown>;
    } catch {
      // Foreign/corrupt drawing metadata: strokes below still import as ink.
      base = {};
    }
  }
  const strokes: unknown[] = [];
  for (const match of xml.matchAll(/<trace(?:\s[^>]*)?>([\s\S]*?)<\/trace>/g)) {
    const body = match[1] ?? '';
    const metaMatch = /<annotation type="dockflow">([\s\S]*?)<\/annotation>/.exec(body);
    let meta: Record<string, unknown> = {};
    if (metaMatch) {
      try {
        meta = JSON.parse(unesc(metaMatch[1] ?? '')) as Record<string, unknown>;
      } catch {
        // Foreign/corrupt trace metadata: the trace points still import.
        meta = {};
      }
    }
    const points = body
      .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
      .split(',')
      .map((chunk) => chunk.trim().split(/\s+/).map(Number))
      .filter((nums) => nums.length >= 2 && nums.every((n) => Number.isFinite(n)))
      .map(([x, y, pressure, t]) => ({ x, y, pressure: pressure ?? 0.5, t: t ?? 0 }));
    if (points.length > 0) strokes.push({ ...meta, points });
  }
  return normalizeDocumentDrawing({ ...base, strokes });
}
