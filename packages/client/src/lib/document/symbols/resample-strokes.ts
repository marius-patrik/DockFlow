import { INK_SAMPLES, type InkPoint, type InkStroke } from './equation-and-ink';

export function resampleStrokes(strokes: InkStroke[]): InkPoint[] {
  const segments: Array<{ from: InkPoint; to: InkPoint; length: number }> = [];
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i += 1) {
      const from = stroke[i - 1] as InkPoint;
      const to = stroke[i] as InkPoint;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length > 0) {
        segments.push({ from, to, length });
        total += length;
      }
    }
  }
  if (total === 0) return [];
  const step = total / (INK_SAMPLES - 1);
  const points: InkPoint[] = [];
  let carry = 0;
  for (const segment of segments) {
    let travelled = carry;
    while (travelled < segment.length && points.length < INK_SAMPLES) {
      const ratio = travelled / segment.length;
      points.push({
        x: segment.from.x + (segment.to.x - segment.from.x) * ratio,
        y: segment.from.y + (segment.to.y - segment.from.y) * ratio,
      });
      travelled += step;
    }
    carry = travelled - segment.length;
  }
  const lastStroke = strokes[strokes.length - 1];
  const last = lastStroke?.[lastStroke.length - 1];
  while (points.length < INK_SAMPLES && last) points.push({ ...last });
  return points.slice(0, INK_SAMPLES);
}
