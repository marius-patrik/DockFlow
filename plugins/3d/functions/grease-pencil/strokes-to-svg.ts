import type { BlenderGreasePencil, BlenderSceneDocument } from '../scene-types';
import { clamp } from './clamp';
import { evaluateGreasePencil } from './evaluate-grease-pencil';

export function strokesToSvg(
  gp: BlenderGreasePencil,
  frame: number,
  document: BlenderSceneDocument,
): string {
  const evaluation = evaluateGreasePencil(document, frame, gp.id);
  const paths: string[] = [];
  for (const layer of evaluation.layers) {
    for (const stroke of layer.strokes) {
      if (stroke.points.length === 0) continue;
      const material = gp.materials.find((entry) => entry.id === stroke.materialId);
      const colour = material?.strokeColor ?? [0, 0, 0, 1];
      const hex = `#${colour
        .slice(0, 3)
        .map((value) =>
          Math.round(clamp(value, 0, 1) * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
      const d = stroke.points
        .map(
          (entry, index) =>
            `${index === 0 ? 'M' : 'L'}${entry.position[0].toFixed(4)} ${(-entry.position[1]).toFixed(4)}`,
        )
        .join(' ');
      paths.push(
        `<path d="${d}${stroke.cyclic ? ' Z' : ''}" fill="${stroke.fill ? hex : 'none'}" stroke="${hex}" stroke-width="${((stroke.points[0]?.radius ?? 0.02) * 2).toFixed(4)}" opacity="${layer.opacity}"/>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 4 4">${paths.join('')}</svg>`;
}
