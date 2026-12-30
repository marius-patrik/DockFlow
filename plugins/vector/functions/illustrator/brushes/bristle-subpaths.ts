import type { BrushDef, StrokeStyle, Subpath } from '../model';
import { sampleSubpath } from './sample-subpath';
import { seededUnit } from './seeded-unit';
import { widthOutlineSubpaths } from './width-outline-subpaths';

/** Bristle brush: seeded strands across the nib, paint-opacity alpha. */
export function bristleSubpaths(
  subpaths: Subpath[],
  brush: BrushDef,
  style: StrokeStyle,
): { subpaths: Subpath[]; opacity: number } {
  const strands = Math.max(3, Math.round((brush.density / 100) * 40));
  const result: Subpath[] = [];
  for (const sp of subpaths) {
    const samples = sampleSubpath(sp, 4);
    if (samples.length < 2) continue;
    for (let s = 0; s < strands; s++) {
      const across = strands === 1 ? 0 : s / (strands - 1) - 0.5;
      const shapeScale =
        brush.bristleShape === 'fan'
          ? 1 - Math.abs(across)
          : brush.bristleShape === 'flat'
            ? 1
            : Math.sqrt(Math.max(0, 1 - (across * 2) ** 2));
      const jitter = seededUnit(s * 131 + (samples[0]?.point.x ?? 0)) - 0.5;
      const width = Math.max(0.4, (brush.thickness / 100) * 3 * shapeScale);
      const strandStyle: StrokeStyle = {
        ...style,
        weight: width,
        widthPoints: [
          { position: 0, width: width * 0.3 },
          { position: 0.15, width },
          { position: 0.85, width },
          { position: 1, width: width * 0.3 },
        ],
      };
      const offset = across * brush.diameter * (style.weight / 2 || 1);
      const centre: Subpath = {
        closed: false,
        anchors: samples.map((sample, i) => {
          const wobble = Math.sin(i * 0.7 + s) * jitter * (1 - brush.stiffness / 100) * 3;
          const reach = (brush.bristleLength / 100) * (1 - Math.abs(jitter) * 0.3);
          void reach;
          return {
            point: {
              x: sample.point.x + sample.normal.x * (offset + wobble),
              y: sample.point.y + sample.normal.y * (offset + wobble),
            },
          };
        }),
      };
      result.push(...widthOutlineSubpaths([centre], strandStyle));
    }
  }
  return { subpaths: result, opacity: brush.paintOpacity / 100 };
}
