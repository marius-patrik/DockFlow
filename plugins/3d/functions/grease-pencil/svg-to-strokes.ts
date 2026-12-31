import type { BlenderGreasePencilStroke, Vec3 } from '../scene-types';
import { strokeFrom } from './stroke-from';

/** Parse SVG path/polyline/polygon geometry into strokes (M/L/Z + points). */
export function svgToStrokes(svg: string, materialId: string): BlenderGreasePencilStroke[] {
  const strokes: BlenderGreasePencilStroke[] = [];
  for (const match of svg.matchAll(/<path[^>]*\bd="([^"]+)"/g)) {
    const tokens = (match[1] ?? '').match(/[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    const positions: Vec3[] = [];
    let cyclic = false;
    let index = 0;
    while (index < tokens.length) {
      const token = tokens[index] as string;
      if (/[Zz]/.test(token)) {
        cyclic = true;
        index += 1;
      } else if (/[MLml]/.test(token)) {
        index += 1;
      } else {
        const x = Number(token);
        const y = Number(tokens[index + 1] ?? 0);
        if (Number.isFinite(x) && Number.isFinite(y)) positions.push([x, -y, 0]);
        index += 2;
      }
    }
    if (positions.length > 1) strokes.push(strokeFrom(materialId, positions, { cyclic }));
  }
  for (const match of svg.matchAll(/<(?:polyline|polygon)[^>]*\bpoints="([^"]+)"/g)) {
    const numbers = (match[1] ?? '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g)?.map(Number) ?? [];
    const positions: Vec3[] = [];
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      positions.push([numbers[index] as number, -(numbers[index + 1] as number), 0]);
    }
    if (positions.length > 1) {
      strokes.push(strokeFrom(materialId, positions, { cyclic: match[0].startsWith('<polygon') }));
    }
  }
  return strokes;
}
