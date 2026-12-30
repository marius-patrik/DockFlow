import type { MetaballStatistics } from './evaluate-metaball';
import { evaluateMetaballMesh } from './evaluate-metaball-mesh';
import { sub } from './evaluate-metaball-sub';
import { metaballBounds } from './metaball-bounds';
import { metaballField } from './metaball-field';
import type { BlenderMetaball, BlenderMetaballElement, Vec3 } from './scene-types';

export function metaballStatistics(
  metaball: BlenderMetaball,
  elements: BlenderMetaballElement[] = metaball.elements,
): MetaballStatistics {
  const mesh = evaluateMetaballMesh(metaball, metaball.resolution, elements);
  let volume = 0;
  let surfaceArea = 0;
  if (mesh) {
    for (const face of mesh.faces) {
      const [a, b, c] = face.map((v) => mesh.vertices[v] as Vec3) as [Vec3, Vec3, Vec3];
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) -
          a[1] * (b[0] * c[2] - b[2] * c[0]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
      const ab = sub(b, a);
      const ac = sub(c, a);
      surfaceArea +=
        Math.hypot(
          ab[1] * ac[2] - ab[2] * ac[1],
          ab[2] * ac[0] - ab[0] * ac[2],
          ab[0] * ac[1] - ab[1] * ac[0],
        ) / 2;
    }
  }
  return {
    elements: elements.length,
    negativeElements: elements.filter((element) => element.negative).length,
    threshold: metaball.threshold,
    vertices: mesh?.vertices.length ?? 0,
    faces: mesh?.faces.length ?? 0,
    volume,
    surfaceArea,
    bounds: metaballBounds(elements),
    centreField: elements.map((element) => metaballField(elements, element.co)),
  };
}
