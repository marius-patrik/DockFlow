import type { ShapedTextLine, TextStatistics } from './evaluate-text';
import { evaluateTextMesh } from './evaluate-text-mesh';
import { placedTextContours } from './placed-text-contours';
import type { BlenderText, Vec3 } from './scene-types';

export function textStatistics(
  text: BlenderText,
  lines: ShapedTextLine[],
  followPath?: Vec3[],
): TextStatistics {
  const { layout } = placedTextContours(text, lines);
  const mesh = evaluateTextMesh(text, lines, followPath);
  let volume = 0;
  for (const face of mesh.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = mesh.vertices[face[0] as number] as Vec3;
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      volume +=
        (a[0] * (b[1] * c[2] - c[1] * b[2]) -
          a[1] * (b[0] * c[2] - c[0] * b[2]) +
          a[2] * (b[0] * c[1] - c[0] * b[1])) /
        6;
    }
  }
  return {
    characters: [...text.body].length,
    lines: layout.lines,
    width: layout.width,
    height: layout.height,
    vertices: mesh.vertices.length,
    faces: mesh.faces.length,
    volume: Math.abs(volume),
  };
}
