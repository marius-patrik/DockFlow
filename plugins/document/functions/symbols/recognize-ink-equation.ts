import {
  INK_SAMPLES,
  type InkCandidate,
  type InkPoint,
  type InkStroke,
  templateClouds,
} from './equation-and-ink';
import { normalizeInk } from './normalize-ink';
import { resampleStrokes } from './resample-strokes';

export function recognizeInkEquation(strokes: InkStroke[]): InkCandidate[] {
  const clean = (Array.isArray(strokes) ? strokes : [])
    .filter((stroke) => Array.isArray(stroke))
    .map((stroke) =>
      stroke
        .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
        .slice(0, 2000),
    )
    .filter((stroke) => stroke.length > 0)
    .slice(0, 16);
  const points = normalizeInk(resampleStrokes(clean));
  if (!points.length) return [];
  return templateClouds
    .map((template) => {
      let distance = 0;
      for (let i = 0; i < INK_SAMPLES; i += 1) {
        const a = points[i] as InkPoint;
        const b = template.points[i] as InkPoint;
        distance += Math.hypot(a.x - b.x, a.y - b.y);
      }
      distance /= INK_SAMPLES;
      return { symbol: template.symbol, score: Math.max(0, 1 - distance / 0.45) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
