import { clamp } from './draw-recognition-clamp';
import { dist } from './draw-recognition-dist';

export function resampleCloud(
  strokes: { x: number; y: number }[][],
  count = 48,
): { x: number; y: number }[] {
  const segments: { a: { x: number; y: number }; b: { x: number; y: number }; len: number }[] = [];
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      const a = stroke[i - 1];
      const b = stroke[i];
      if (!a || !b) continue;
      const len = dist(a, b);
      segments.push({ a, b, len });
      total += len;
    }
    if (stroke.length === 1) segments.push({ a: stroke[0]!, b: stroke[0]!, len: 0 });
  }
  if (total === 0) return strokes.flat().slice(0, count);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    let target = (i / (count - 1)) * total;
    for (const seg of segments) {
      if (target <= seg.len || seg === segments[segments.length - 1]) {
        const t = seg.len === 0 ? 0 : clamp(target / seg.len, 0, 1);
        out.push({ x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t });
        break;
      }
      target -= seg.len;
    }
  }
  return out;
}
