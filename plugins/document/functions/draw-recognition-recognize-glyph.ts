import type { InkStroke } from './draw';
import type { RecognitionCandidate } from './draw-recognition';
import { clamp } from './draw-recognition-clamp';
import { cloudDistance } from './draw-recognition-cloud-distance';
import { normalizeCloud } from './draw-recognition-normalize-cloud';
import { resampleCloud } from './draw-recognition-resample-cloud';

export function recognizeGlyph(
  strokes: InkStroke[],
  templates: Record<string, [number, number][][]>,
): RecognitionCandidate[] {
  const cloud = normalizeCloud(resampleCloud(strokes.map((s) => s.points)));
  // A bare narrow vertical stroke is I (templates carry serifs).
  const rawPoints = strokes.flatMap((s) => s.points);
  const rawW = Math.max(...rawPoints.map((p) => p.x)) - Math.min(...rawPoints.map((p) => p.x));
  const rawH = Math.max(...rawPoints.map((p) => p.y)) - Math.min(...rawPoints.map((p) => p.y));
  if (templates.I && rawH > 0 && rawW / rawH < 0.18) {
    return [
      { text: 'I', confidence: 0.95 },
      { text: '1', confidence: 0.6 },
      { text: 'L', confidence: 0.4 },
    ];
  }
  return Object.entries(templates)
    .map(([text, template]) => {
      const templateCloud = normalizeCloud(
        resampleCloud(template.map((stroke) => stroke.map(([x, y]) => ({ x, y })))),
      );
      const d = cloudDistance(cloud, templateCloud);
      return { text, confidence: clamp(1 - d * 2.2, 0, 1) };
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5);
}
