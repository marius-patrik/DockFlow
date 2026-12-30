import type { CadSketchEntity, CadSketchText } from '../cad-types';
import { samplePath } from './sample-path';
import type { SketchPoint } from './sketch-geometry';
import { FALLBACK_GLYPH, GLYPHS, SKETCH_TEXT_ADVANCE } from './sketch-planes';
import { finite } from './sketch-planes-finite';

const foldChar = (ch: string): string => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/**
 * Explode sketch text to profile line entities. Straight text sits
 * on the anchor baseline with align applied; text on a path places
 * glyphs by arc length along a line/arc/circle entity, rotated to
 * the path tangent, baseline on the path. Bold adds an offset
 * double stroke; italic shears. Height is cap height in mm.
 */
export function explodeSketchText(text: CadSketchText, path?: CadSketchEntity): CadSketchEntity[] {
  const height = Math.max(0.1, finite(text.height, 5));
  const unit = height / 6;
  const chars = [...(text.text ?? '')].slice(0, 200);
  const totalWidth = chars.length * SKETCH_TEXT_ADVANCE * unit;
  const startOffset =
    text.align === 'centre' ? -totalWidth / 2 : text.align === 'right' ? -totalWidth : 0;

  const glyphSegments = (ch: string): Array<[SketchPoint, SketchPoint]> => {
    const def = GLYPHS[foldChar(ch)] ?? FALLBACK_GLYPH;
    const segments: Array<[SketchPoint, SketchPoint]> = [];
    for (const polyline of def.split(';')) {
      const pts = polyline
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((pair) => pair.split(',').map(Number) as SketchPoint);
      for (let i = 1; i < pts.length; i++)
        segments.push([pts[i - 1] as SketchPoint, pts[i] as SketchPoint]);
    }
    return segments;
  };

  const place = (
    local: SketchPoint,
    charIndex: number,
  ): { point: SketchPoint; tangent: SketchPoint } => {
    const along = startOffset + (charIndex * SKETCH_TEXT_ADVANCE + local[0]) * unit;
    const shearX = text.italic ? local[1] * unit * 0.25 : 0;
    if (!path) {
      return {
        point: [finite(text.x, 0) + along + shearX, finite(text.y, 0) + local[1] * unit],
        tangent: [1, 0],
      };
    }
    const sample = samplePath(path, along);
    const normal: SketchPoint = [-sample.tangent[1], sample.tangent[0]];
    return {
      point: [
        sample.point[0] + normal[0] * local[1] * unit + sample.tangent[0] * shearX,
        sample.point[1] + normal[1] * local[1] * unit + sample.tangent[1] * shearX,
      ],
      tangent: sample.tangent,
    };
  };

  const entities: CadSketchEntity[] = [];
  chars.forEach((ch, charIndex) => {
    for (const [a, b] of glyphSegments(ch)) {
      const pa = place(a, charIndex).point;
      const pb = place(b, charIndex).point;
      entities.push({ type: 'line', x1: pa[0], y1: pa[1], x2: pb[0], y2: pb[1] });
      if (text.bold) {
        const off = height * 0.06;
        entities.push({
          type: 'line',
          x1: pa[0] + off,
          y1: pa[1],
          x2: pb[0] + off,
          y2: pb[1],
        });
      }
    }
  });
  return entities;
}
