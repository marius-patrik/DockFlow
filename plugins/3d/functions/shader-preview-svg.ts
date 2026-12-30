import { clamp } from './clamp';
import { evaluateShaderTree } from './evaluate-shader-tree';
import { linearToHex } from './linear-to-hex';
import type { BlenderImage, BlenderMaterial, BlenderNodeGroup, Vec3 } from './scene-types';

/** Deterministic UV-space preview thumbnail: evaluated base
 * colour (+ emission) on a grid, as SVG. */
export function shaderPreviewSvg(
  material: BlenderMaterial,
  size = 160,
  cells = 16,
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): string {
  const cell = size / cells;
  const rects: string[] = [];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const evaluation = evaluateShaderTree(
        material,
        {
          uv: [(x + 0.5) / cells, 1 - (y + 0.5) / cells],
          position: [(x + 0.5) / cells - 0.5, (y + 0.5) / cells - 0.5, 0],
        },
        images,
        groups,
      );
      const p = evaluation.principled;
      const color: Vec3 = [
        clamp(p.baseColor[0] + p.emissionColor[0] * p.emissionStrength),
        clamp(p.baseColor[1] + p.emissionColor[1] * p.emissionStrength),
        clamp(p.baseColor[2] + p.emissionColor[2] * p.emissionStrength),
      ];
      rects.push(
        `<rect x="${(x * cell).toFixed(1)}" y="${(y * cell).toFixed(1)}" width="${(cell + 0.5).toFixed(1)}" height="${(cell + 0.5).toFixed(1)}" fill="${linearToHex(color)}" fill-opacity="${clamp(p.alpha, 0.15, 1)}"/>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rects.join('')}</svg>`;
}
