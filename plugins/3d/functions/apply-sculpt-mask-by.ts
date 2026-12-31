import { faceNormal } from './face-normal';
import { pointInLasso } from './point-in-lasso';
import type { BlenderMesh, Vec3 } from './scene-types';
import { clampSculptValue, cloneSculptMesh, sculptDataOf, vertexNormals } from './sculpt';
import type { SculptMaskByOperator, SculptMaskByOptions } from './sculpt-advanced';
import { trimFaces } from './trim-faces';

/** Generate a mask from geometry/attributes (Blender Mask menu).
 * byCavity masks concave areas (vertex below neighbour average
 * along its normal), byNormal masks faces pointing along an axis,
 * byFaceSet/byColor select by stored data, sliceByMask deletes
 * fully-masked faces instead of writing a mask. */
export function applySculptMaskBy(
  mesh: BlenderMesh,
  operator: SculptMaskByOperator,
  options: SculptMaskByOptions = {},
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = sculptDataOf(result);
  result.sculpt = data;
  if (operator === 'box' || operator === 'lasso') {
    const value = clampSculptValue(options.value ?? 1, 0, 1);
    const invert = options.invert === true;
    const min = options.min ?? [-0.5, 0, -0.5];
    const max = options.max ?? [0.5, 0.5, 0.5];
    data.mask = result.vertices.map((vertex) => {
      const inside =
        operator === 'box'
          ? vertex.every(
              (coordinate, axis) =>
                coordinate >= (min[axis] as number) && coordinate <= (max[axis] as number),
            )
          : pointInLasso(vertex, options.polygon ?? [], options.normal ?? [0, 0, 1]);
      return inside !== invert ? value : 0;
    });
    return result;
  }
  if (operator === 'sliceByMask') {
    return trimFaces(result, (face) => face.every((v) => (data.mask[v] as number) >= 0.99));
  }
  if (operator === 'byCavity') {
    const normals = vertexNormals(result);
    const neighbours = result.vertices.map(() => new Set<number>());
    for (const face of result.faces) {
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        neighbours[a]?.add(b);
        neighbours[b]?.add(a);
      }
    }
    data.mask = result.vertices.map((vertex, i) => {
      const around = [...(neighbours[i] ?? [])];
      if (around.length === 0) return 0;
      const average: Vec3 = [0, 0, 0];
      for (const n of around) {
        const v = result.vertices[n] as Vec3;
        average[0] += v[0] / around.length;
        average[1] += v[1] / around.length;
        average[2] += v[2] / around.length;
      }
      const normal = normals[i] as Vec3;
      const cavity =
        (average[0] - vertex[0]) * normal[0] +
        (average[1] - vertex[1]) * normal[1] +
        (average[2] - vertex[2]) * normal[2];
      return clampSculptValue(cavity * 8, 0, 1);
    });
    return result;
  }
  if (operator === 'byNormal') {
    const axis = options.axis === 0 || options.axis === 2 ? options.axis : 1;
    const threshold = clampSculptValue(options.threshold ?? 0.5, -1, 1);
    const weights = result.vertices.map(() => 0);
    const counts = result.vertices.map(() => 0);
    result.faces.forEach((face) => {
      const alignment = faceNormal(result, face)[axis] as number;
      const weight = clampSculptValue(
        (alignment - threshold) / Math.max(1 - threshold, 1e-6),
        0,
        1,
      );
      for (const v of face) {
        weights[v] = (weights[v] as number) + weight;
        counts[v] = (counts[v] as number) + 1;
      }
    });
    data.mask = weights.map((w, i) => (counts[i] ? w / (counts[i] as number) : 0));
    return result;
  }
  if (operator === 'byFaceSet') {
    const id = Math.max(0, Math.round(options.faceSetId ?? 1));
    const mask = result.vertices.map(() => 0);
    result.faces.forEach((face, faceIndex) => {
      if (data.faceSets[faceIndex] === id) for (const v of face) mask[v] = 1;
    });
    data.mask = mask;
    return result;
  }
  // byColor
  const target = options.color ?? [1, 1, 1];
  data.mask = data.colors.map((color) => {
    const distance = Math.hypot(color[0] - target[0], color[1] - target[1], color[2] - target[2]);
    return clampSculptValue(1 - distance / Math.sqrt(3), 0, 1);
  });
  return result;
}
