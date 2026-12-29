import { faceCentroid, faceNormal } from './mesh-geometry';
import type { BlenderMesh, Vec3 } from './scene-types';
import { clampSculptValue, cloneSculptMesh, sculptDataOf, vertexNormals } from './sculpt';
import { pointInLasso } from './sculpt-stroke';

/** Advanced sculpt operators (slice 16, parity §6): mask-by-*
 * generation, hide/show face sets, and trim / project-line cuts.
 * All deterministic and server-side like the brush engine; trim is
 * a topology cut (faces removed, vertices compacted, sculpt arrays
 * remapped, multires stack dropped as with remesh). */

export type SculptMaskByOperator =
  'byCavity' | 'byNormal' | 'byFaceSet' | 'byColor' | 'sliceByMask' | 'box' | 'lasso';

export const SCULPT_MASK_BY_OPERATORS: SculptMaskByOperator[] = [
  'byCavity',
  'byNormal',
  'byFaceSet',
  'byColor',
  'sliceByMask',
  'box',
  'lasso',
];

export interface SculptMaskByOptions {
  /** Normal axis for byNormal (0/1/2) and minimum alignment 0..1. */
  axis?: number | undefined;
  threshold?: number | undefined;
  /** Face-set id for byFaceSet. */
  faceSetId?: number | undefined;
  /** Target colour for byColor; mask = closeness to it. */
  /** Region for box/lasso mask (slice 18). Box defaults to the
   * top half of the unit cube; lasso is a polygon projected along
   * normal. Inside gets value (default 1), outside 0; invert swaps. */
  min?: Vec3 | undefined;
  max?: Vec3 | undefined;
  polygon?: Vec3[] | undefined;
  normal?: Vec3 | undefined;
  invert?: boolean | undefined;
  value?: number | undefined;
  color?: Vec3 | undefined;
}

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

export type SculptHideOperator =
  'hideFaceSet' | 'hideBox' | 'hideLasso' | 'hideOtherFaceSets' | 'invertHidden' | 'showAll';

export const SCULPT_HIDE_OPERATORS: SculptHideOperator[] = [
  'hideFaceSet',
  'hideBox',
  'hideLasso',
  'hideOtherFaceSets',
  'invertHidden',
  'showAll',
];

/** Hide/show faces (viewport skips hidden faces; geometry and
 * sculpt data are untouched). hideBox hides faces whose centroid
 * is inside the given axis-aligned box. */
export function applySculptHide(
  mesh: BlenderMesh,
  operator: SculptHideOperator,
  options: {
    faceSetId?: number | undefined;
    min?: Vec3 | undefined;
    max?: Vec3 | undefined;
    polygon?: Vec3[] | undefined;
    normal?: Vec3 | undefined;
  } = {},
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = sculptDataOf(result);
  result.sculpt = data;
  const hidden = data.hiddenFaces ?? result.faces.map(() => false);
  if (operator === 'showAll') data.hiddenFaces = hidden.map(() => false);
  else if (operator === 'invertHidden') data.hiddenFaces = hidden.map((h) => !h);
  else if (operator === 'hideFaceSet') {
    const id = Math.max(0, Math.round(options.faceSetId ?? 1));
    data.hiddenFaces = hidden.map((h, i) => h || data.faceSets[i] === id);
  } else if (operator === 'hideOtherFaceSets') {
    // Auto-hide: keep only the active face set visible.
    const id = Math.max(0, Math.round(options.faceSetId ?? 1));
    data.hiddenFaces = hidden.map((h, i) => h || data.faceSets[i] !== id);
  } else if (operator === 'hideLasso') {
    data.hiddenFaces = hidden.map((h, i) => {
      if (h) return true;
      const centroid = faceCentroid(result, result.faces[i] as number[]);
      return pointInLasso(centroid, options.polygon ?? [], options.normal ?? [0, 0, 1]);
    });
  } else {
    const min = options.min ?? [-0.5, -0.5, -0.5];
    const max = options.max ?? [0.5, 0.5, 0.5];
    data.hiddenFaces = hidden.map((h, i) => {
      if (h) return true;
      const c = faceCentroid(result, result.faces[i] as number[]);
      return c.every(
        (value, axis) => value >= (min[axis] as number) && value <= (max[axis] as number),
      );
    });
  }
  return result;
}

/** Remove faces matching the predicate, compact vertices, remap
 * mask/colour/face-set/hidden arrays, drop the multires stack. */
export function trimFaces(
  mesh: BlenderMesh,
  remove: (face: number[], faceIndex: number) => boolean,
): BlenderMesh {
  const data = sculptDataOf(mesh);
  const keptFaces: number[][] = [];
  const keptFaceSets: number[] = [];
  const keptHidden: boolean[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (remove(face, faceIndex)) return;
    keptFaces.push(face);
    keptFaceSets.push(data.faceSets[faceIndex] as number);
    keptHidden.push(data.hiddenFaces?.[faceIndex] ?? false);
  });
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  const mask: number[] = [];
  const colors: Vec3[] = [];
  const faces = keptFaces.map((face) =>
    face.map((v) => {
      let next = remap.get(v);
      if (next === undefined) {
        next = vertices.length;
        remap.set(v, next);
        vertices.push([...(mesh.vertices[v] as Vec3)] as Vec3);
        mask.push(data.mask[v] as number);
        colors.push([...(data.colors[v] as Vec3)] as Vec3);
      }
      return next;
    }),
  );
  return {
    vertices,
    faces,
    shadeSmooth: mesh.shadeSmooth,
    sculpt: { mask, faceSets: keptFaceSets, colors, hiddenFaces: keptHidden },
  };
}

export type SculptTrimMode = 'box' | 'plane' | 'projectLine';

/** Trim tools (slice 16): box removes faces inside an AABB, plane
 * removes faces beyond a plane, projectLine removes faces beyond
 * a plane through a line (point + direction, cut normal given) —
 * the silhouette cut. Boolean capping of the opening remains. */
export function applySculptTrim(
  mesh: BlenderMesh,
  mode: SculptTrimMode,
  options: {
    min?: Vec3 | undefined;
    max?: Vec3 | undefined;
    point?: Vec3 | undefined;
    normal?: Vec3 | undefined;
    invert?: boolean | undefined;
  } = {},
): BlenderMesh {
  const invert = options.invert === true;
  if (mode === 'box') {
    const min = options.min ?? [-0.5, -0.5, -0.5];
    const max = options.max ?? [0.5, 0.5, 0.5];
    return trimFaces(mesh, (face) => {
      const c = faceCentroid(mesh, face);
      const inside = c.every(
        (value, axis) => value >= (min[axis] as number) && value <= (max[axis] as number),
      );
      return invert ? !inside : inside;
    });
  }
  const point = options.point ?? [0, 0, 0];
  const raw = options.normal ?? [0, 1, 0];
  const length = Math.hypot(raw[0], raw[1], raw[2]) || 1;
  const normal: Vec3 = [raw[0] / length, raw[1] / length, raw[2] / length];
  return trimFaces(mesh, (face) => {
    const c = faceCentroid(mesh, face);
    const side =
      (c[0] - point[0]) * normal[0] + (c[1] - point[1]) * normal[1] + (c[2] - point[2]) * normal[2];
    return invert ? side < 0 : side > 0;
  });
}
