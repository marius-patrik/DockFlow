import type { BlenderMesh, BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';

/** Multiresolution sculpting (slice 15, parity §6): a stack of
 * subdivision levels stored on the mesh; the editable mesh mirrors
 * the sculpt level. Subdividing appends a level (Catmull-Clark or
 * simple/linear) with mask/paint interpolated and face sets carried
 * to child faces. Sculpt edits at any level propagate to higher
 * levels by preserving each higher level's displacement over the
 * subdivided lower level; reshape/apply-base propagate the sculpted
 * shape down to the base. Vertex ordering is originals first, then
 * edge points, then face points, so lower-level vertices are a
 * prefix of the next level (reshape extraction + unsubdivide).
 * Deterministic and server-side, like the rest of sculpt. */

export const MULTIRES_MAX_LEVELS = 6;
export const MULTIRES_MAX_VERTICES = 200000;

export type MultiresSubdivisionType = BlenderMultires['subdivisionType'];

export type SculptMultiresOperator =
  | 'subdivide'
  | 'subdivideSimple'
  | 'deleteHigher'
  | 'deleteLower'
  | 'reshape'
  | 'applyBase'
  | 'rebuildSubdivisions'
  | 'unsubdivide'
  | 'setSculptLevel'
  | 'setPreviewLevel'
  | 'setRenderLevel';

export const SCULPT_MULTIRES_OPERATORS: SculptMultiresOperator[] = [
  'subdivide',
  'subdivideSimple',
  'deleteHigher',
  'deleteLower',
  'reshape',
  'applyBase',
  'rebuildSubdivisions',
  'unsubdivide',
  'setSculptLevel',
  'setPreviewLevel',
  'setRenderLevel',
];

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const average = (points: Vec3[]): Vec3 =>
  scale(
    points.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]),
    1 / Math.max(1, points.length),
  );

type SculptData = NonNullable<BlenderMesh['sculpt']>;

function levelFromMesh(mesh: BlenderMesh): BlenderMultiresLevel {
  const data = mesh.sculpt;
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    mask: mesh.vertices.map((_, i) => clamp(data?.mask[i] ?? 0, 0, 1)),
    faceSets: mesh.faces.map((_, i) => Math.max(0, Math.round(data?.faceSets[i] ?? 0))),
    colors: mesh.vertices.map((_, i) => {
      const c = data?.colors[i];
      return c
        ? ([clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)] as Vec3)
        : ([1, 1, 1] as Vec3);
    }),
  };
}

function cloneLevel(level: BlenderMultiresLevel): BlenderMultiresLevel {
  return {
    vertices: level.vertices.map((v) => [...v] as Vec3),
    faces: level.faces.map((f) => [...f]),
    mask: [...level.mask],
    faceSets: [...level.faceSets],
    colors: level.colors.map((c) => [...c] as Vec3),
  };
}

export function cloneMultires(multires: BlenderMultires): BlenderMultires {
  return {
    levels: multires.levels.map(cloneLevel),
    sculptLevel: multires.sculptLevel,
    previewLevel: multires.previewLevel,
    renderLevel: multires.renderLevel,
    subdivisionType: multires.subdivisionType,
  };
}

/** Validated multires stack, or undefined when absent/malformed. */
export function multiresOf(mesh: BlenderMesh): BlenderMultires | undefined {
  const multires = mesh.sculpt?.multires;
  if (!multires || !Array.isArray(multires.levels) || multires.levels.length === 0) {
    return undefined;
  }
  const levels = multires.levels.slice(0, MULTIRES_MAX_LEVELS + 1).map((level) =>
    levelFromMesh({
      vertices: level.vertices ?? [],
      faces: level.faces ?? [],
      sculpt: {
        mask: level.mask ?? [],
        faceSets: level.faceSets ?? [],
        colors: level.colors ?? [],
      },
    }),
  );
  const top = levels.length - 1;
  return {
    levels,
    sculptLevel: Math.round(clamp(multires.sculptLevel, 0, top)),
    previewLevel: Math.round(clamp(multires.previewLevel, 0, top)),
    renderLevel: Math.round(clamp(multires.renderLevel, 0, top)),
    subdivisionType: multires.subdivisionType === 'simple' ? 'simple' : 'catmullClark',
  };
}

function meshFromLevel(
  mesh: BlenderMesh,
  multires: BlenderMultires,
  levelIndex: number,
): BlenderMesh {
  const level = multires.levels[levelIndex] as BlenderMultiresLevel;
  return {
    vertices: level.vertices.map((v) => [...v] as Vec3),
    faces: level.faces.map((f) => [...f]),
    shadeSmooth: mesh.shadeSmooth,
    sculpt: {
      mask: [...level.mask],
      faceSets: [...level.faceSets],
      colors: level.colors.map((c) => [...c] as Vec3),
      multires: cloneMultires(multires),
    },
  };
}

interface Subdivided {
  level: BlenderMultiresLevel;
  /** Positions the subdivision alone produces (before displacement). */
  basePositions: Vec3[];
}

/** One subdivision step. Original vertices keep their indices; edge
 * points follow, then face points. Child faces inherit face sets;
 * mask/paint interpolate (edge = endpoint average, face = corner
 * average). */
export function subdivideLevel(
  level: BlenderMultiresLevel,
  type: MultiresSubdivisionType,
): Subdivided {
  const facePoints = level.faces.map((face) => average(face.map((v) => level.vertices[v] as Vec3)));
  const edgeFaces = new Map<string, number[]>();
  const edgeEnds = new Map<string, [number, number]>();
  level.faces.forEach((face, fi) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeEnds.set(key, a < b ? [a, b] : [b, a]);
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), fi]);
    });
  });
  const vertices: Vec3[] = [];
  const mask: number[] = [];
  const colors: Vec3[] = [];
  // Vertex points.
  const vertexFaces: number[][] = level.vertices.map(() => []);
  const vertexEdges: string[][] = level.vertices.map(() => []);
  level.faces.forEach((face, fi) => {
    for (const v of face) vertexFaces[v]?.push(fi);
  });
  for (const [key, [a, b]] of edgeEnds) {
    vertexEdges[a]?.push(key);
    vertexEdges[b]?.push(key);
  }
  level.vertices.forEach((p, v) => {
    let point: Vec3;
    if (type === 'simple') {
      point = [...p] as Vec3;
    } else {
      const faces = vertexFaces[v] as number[];
      const edges = vertexEdges[v] as string[];
      const boundary = edges.filter((k) => (edgeFaces.get(k) as number[]).length !== 2);
      if (boundary.length === 2) {
        const others = boundary.map((k) => {
          const [a, b] = edgeEnds.get(k) as [number, number];
          return level.vertices[a === v ? b : a] as Vec3;
        });
        point = scale(add(scale(p, 6), add(others[0] as Vec3, others[1] as Vec3)), 1 / 8);
      } else if (faces.length === 0 || edges.length === 0) {
        point = [...p] as Vec3;
      } else {
        const n = edges.length;
        const q = average(faces.map((fi) => facePoints[fi] as Vec3));
        const r = average(
          edges.map((k) => {
            const [a, b] = edgeEnds.get(k) as [number, number];
            return scale(add(level.vertices[a] as Vec3, level.vertices[b] as Vec3), 0.5);
          }),
        );
        point = scale(add(add(q, scale(r, 2)), scale(p, n - 3)), 1 / n);
      }
    }
    vertices.push(point);
    mask.push(level.mask[v] as number);
    colors.push([...(level.colors[v] as Vec3)] as Vec3);
  });
  // Edge points.
  const edgePointIndex = new Map<string, number>();
  for (const [key, [a, b]] of edgeEnds) {
    const pa = level.vertices[a] as Vec3;
    const pb = level.vertices[b] as Vec3;
    const faces = edgeFaces.get(key) as number[];
    const point =
      type === 'catmullClark' && faces.length === 2
        ? scale(
            add(
              add(pa, pb),
              add(facePoints[faces[0] as number] as Vec3, facePoints[faces[1] as number] as Vec3),
            ),
            0.25,
          )
        : scale(add(pa, pb), 0.5);
    edgePointIndex.set(key, vertices.length);
    vertices.push(point);
    mask.push(((level.mask[a] as number) + (level.mask[b] as number)) / 2);
    colors.push(average([level.colors[a] as Vec3, level.colors[b] as Vec3]));
  }
  // Face points.
  const facePointIndex = facePoints.map((p, fi) => {
    vertices.push(p);
    const face = level.faces[fi] as number[];
    mask.push(face.reduce((sum, v) => sum + (level.mask[v] as number), 0) / face.length);
    colors.push(average(face.map((v) => level.colors[v] as Vec3)));
    return vertices.length - 1;
  });
  const faces: number[][] = [];
  const faceSets: number[] = [];
  level.faces.forEach((face, fi) => {
    face.forEach((v, i) => {
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const eNext = edgePointIndex.get(v < next ? `${v}-${next}` : `${next}-${v}`) as number;
      const ePrev = edgePointIndex.get(v < prev ? `${v}-${prev}` : `${prev}-${v}`) as number;
      faces.push([v, eNext, facePointIndex[fi] as number, ePrev]);
      faceSets.push(level.faceSets[fi] as number);
    });
  });
  const subdivided: BlenderMultiresLevel = { vertices, faces, mask, faceSets, colors };
  return { level: subdivided, basePositions: vertices.map((v) => [...v] as Vec3) };
}

/** Displacements of level k over the subdivided level k−1. */
function displacementsOf(multires: BlenderMultires, k: number): Vec3[] {
  const lower = multires.levels[k - 1] as BlenderMultiresLevel;
  const upper = multires.levels[k] as BlenderMultiresLevel;
  const { basePositions } = subdivideLevel(lower, multires.subdivisionType);
  return upper.vertices.map((v, i) => sub(v, basePositions[i] ?? v));
}

/** Displacements above `from`, captured BEFORE the level at `from`
 * changes — capturing after would absorb the edit into the
 * displacement and the higher levels would not move. */
function captureDisplacements(multires: BlenderMultires, from: number): Vec3[][] {
  const displacements: Vec3[][] = [];
  for (let k = from + 1; k < multires.levels.length; k++) {
    displacements[k] = displacementsOf(multires, k);
  }
  return displacements;
}

/** Re-evaluate levels above `from` preserving their displacements. */
function propagateHigher(
  multires: BlenderMultires,
  from: number,
  displacements = captureDisplacements(multires, from),
): void {
  for (let k = from + 1; k < multires.levels.length; k++) {
    const lower = multires.levels[k - 1] as BlenderMultiresLevel;
    const { basePositions } = subdivideLevel(lower, multires.subdivisionType);
    const upper = multires.levels[k] as BlenderMultiresLevel;
    upper.vertices = basePositions.map((p, i) => add(p, displacements[k]?.[i] ?? [0, 0, 0]));
  }
}

/** Sync a sculpt edit (stroke/filter/mask/face-set/paint) into the
 * stack and propagate it upward. Topology-changing edits (remesh,
 * dyntopo) drop the stack, as in Blender. Meshes without multires
 * pass through untouched. */
export function syncMultiresAfterEdit(mesh: BlenderMesh): BlenderMesh {
  const multires = multiresOf(mesh);
  if (!multires) return mesh;
  const level = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
  if (mesh.vertices.length !== level.vertices.length || mesh.faces.length !== level.faces.length) {
    const data = mesh.sculpt as SculptData;
    return {
      ...mesh,
      sculpt: { mask: data.mask, faceSets: data.faceSets, colors: data.colors },
    };
  }
  const displacements = captureDisplacements(multires, multires.sculptLevel);
  multires.levels[multires.sculptLevel] = levelFromMesh(mesh);
  propagateHigher(multires, multires.sculptLevel, displacements);
  return meshFromLevel(mesh, multires, multires.sculptLevel);
}

function ensureMultires(mesh: BlenderMesh): BlenderMultires {
  return (
    multiresOf(mesh) ?? {
      levels: [levelFromMesh(mesh)],
      sculptLevel: 0,
      previewLevel: 0,
      renderLevel: 0,
      subdivisionType: 'catmullClark',
    }
  );
}

/** Reshape: lower levels take the sculpted shape (original-vertex
 * prefix extraction per level), higher displacements preserved. */
function reshape(multires: BlenderMultires): void {
  for (let k = multires.sculptLevel - 1; k >= 0; k--) {
    const upper = multires.levels[k + 1] as BlenderMultiresLevel;
    const lower = multires.levels[k] as BlenderMultiresLevel;
    lower.vertices = upper.vertices.slice(0, lower.vertices.length).map((v) => [...v] as Vec3);
  }
  propagateHigher(multires, multires.sculptLevel);
}

/** Reverse one subdivision step using the originals-first ordering:
 * the lower level is the vertex prefix; its faces are recovered by
 * grouping child quads around each face point. Returns undefined
 * when the topology is not a subdivision of anything. */
function unsubdivideLevel(level: BlenderMultiresLevel): BlenderMultiresLevel | undefined {
  // Child faces are quads [vertex, edge, facePoint, edge]; face
  // points are the vertices that only appear in position 2.
  const inFacePointSlot = new Set<number>();
  const elsewhere = new Set<number>();
  for (const face of level.faces) {
    if (face.length !== 4) return undefined;
    face.forEach((v, i) => {
      (i === 2 ? inFacePointSlot : elsewhere).add(v);
    });
  }
  const facePoints = [...inFacePointSlot].filter((v) => !elsewhere.has(v));
  if (facePoints.length === 0) return undefined;
  const byFacePoint = new Map<number, number[][]>();
  for (const face of level.faces) {
    const key = face[2] as number;
    byFacePoint.set(key, [...(byFacePoint.get(key) ?? []), face]);
  }
  const lowerFaces: number[][] = [];
  const lowerFaceSets: number[] = [];
  for (const [facePoint, children] of byFacePoint) {
    // Order children by chaining edge points: child i ends with the
    // edge point the next child starts after its vertex.
    const ordered: number[][] = [children[0] as number[]];
    const rest = children.slice(1);
    while (rest.length > 0) {
      const tail = ordered[ordered.length - 1] as number[];
      const nextIndex = rest.findIndex((child) => child[3] === tail[1]);
      if (nextIndex < 0) return undefined;
      ordered.push(rest.splice(nextIndex, 1)[0] as number[]);
    }
    void facePoint;
    lowerFaces.push(ordered.map((child) => child[0] as number));
    const firstChild = level.faces.indexOf(children[0] as number[]);
    lowerFaceSets.push(level.faceSets[firstChild] ?? 0);
  }
  const lowerVertexCount = Math.max(...lowerFaces.flat()) + 1;
  if (lowerVertexCount >= level.vertices.length) return undefined;
  return {
    vertices: level.vertices.slice(0, lowerVertexCount).map((v) => [...v] as Vec3),
    faces: lowerFaces,
    mask: level.mask.slice(0, lowerVertexCount),
    faceSets: lowerFaceSets,
    colors: level.colors.slice(0, lowerVertexCount).map((c) => [...c] as Vec3),
  };
}

export interface SculptMultiresStatistics {
  hasMultires: boolean;
  levelCount: number;
  sculptLevel: number;
  previewLevel: number;
  renderLevel: number;
  subdivisionType: MultiresSubdivisionType;
  /** Vertex/face counts per level, base first. */
  levels: Array<{ vertices: number; faces: number }>;
}

export function multiresStatistics(mesh: BlenderMesh): SculptMultiresStatistics {
  const multires = multiresOf(mesh);
  if (!multires) {
    return {
      hasMultires: false,
      levelCount: 0,
      sculptLevel: 0,
      previewLevel: 0,
      renderLevel: 0,
      subdivisionType: 'catmullClark',
      levels: [],
    };
  }
  return {
    hasMultires: true,
    levelCount: multires.levels.length,
    sculptLevel: multires.sculptLevel,
    previewLevel: multires.previewLevel,
    renderLevel: multires.renderLevel,
    subdivisionType: multires.subdivisionType,
    levels: multires.levels.map((level) => ({
      vertices: level.vertices.length,
      faces: level.faces.length,
    })),
  };
}

/** Rebuild subdivisions: reconstruct the stack from the highest
 * level by repeated unsubdivision; top shape preserved exactly. */
function rebuildSubdivisions(multires: BlenderMultires): void {
  const top = multires.levels.length - 1;
  const rebuilt: BlenderMultiresLevel[] = [multires.levels[top] as BlenderMultiresLevel];
  let cursor = rebuilt[0] as BlenderMultiresLevel;
  while (rebuilt.length <= MULTIRES_MAX_LEVELS) {
    const lower = unsubdivideLevel(cursor);
    if (!lower) break;
    rebuilt.unshift(lower);
    cursor = lower;
  }
  if (rebuilt.length === 1) {
    throw new Error('Highest level is not a subdivision; nothing to rebuild');
  }
  multires.levels = rebuilt;
  multires.sculptLevel = rebuilt.length - 1;
  multires.previewLevel = multires.sculptLevel;
  multires.renderLevel = multires.sculptLevel;
}

/** Apply a multires operator. Throws with a plain message when the
 * operator does not apply (no higher level, vertex cap, …) so the
 * panel/MCP caller sees why instead of a silent no-op. */
export function applySculptMultiresOperator(
  mesh: BlenderMesh,
  operator: SculptMultiresOperator,
  level?: number,
): BlenderMesh {
  const multires = ensureMultires(mesh);
  const displacements = captureDisplacements(multires, multires.sculptLevel);
  // The editable mesh is the truth for the sculpt level.
  multires.levels[multires.sculptLevel] = levelFromMesh(mesh);
  const top = multires.levels.length - 1;
  if (
    operator === 'subdivide' ||
    operator === 'subdivideSimple' ||
    operator === 'deleteHigher' ||
    operator.startsWith('set')
  ) {
    propagateHigher(multires, multires.sculptLevel, displacements);
  }
  switch (operator) {
    case 'subdivide':
    case 'subdivideSimple': {
      if (multires.levels.length > MULTIRES_MAX_LEVELS) {
        throw new Error(`Multires is capped at ${MULTIRES_MAX_LEVELS} subdivision levels`);
      }
      multires.subdivisionType = operator === 'subdivideSimple' ? 'simple' : 'catmullClark';
      const highest = multires.levels[top] as BlenderMultiresLevel;
      const { level: next } = subdivideLevel(highest, multires.subdivisionType);
      if (next.vertices.length > MULTIRES_MAX_VERTICES) {
        throw new Error(
          `Subdividing would exceed the ${MULTIRES_MAX_VERTICES} vertex multires cap`,
        );
      }
      multires.levels.push(next);
      multires.sculptLevel = multires.levels.length - 1;
      multires.previewLevel = multires.sculptLevel;
      multires.renderLevel = multires.sculptLevel;
      break;
    }
    case 'deleteHigher': {
      if (multires.sculptLevel >= top) throw new Error('No higher multires level to delete');
      multires.levels = multires.levels.slice(0, multires.sculptLevel + 1);
      multires.previewLevel = Math.min(multires.previewLevel, multires.sculptLevel);
      multires.renderLevel = Math.min(multires.renderLevel, multires.sculptLevel);
      break;
    }
    case 'deleteLower': {
      if (multires.sculptLevel === 0) throw new Error('No lower multires level to delete');
      multires.levels = multires.levels.slice(multires.sculptLevel);
      multires.previewLevel = Math.max(0, multires.previewLevel - multires.sculptLevel);
      multires.renderLevel = Math.max(0, multires.renderLevel - multires.sculptLevel);
      multires.sculptLevel = 0;
      break;
    }
    case 'reshape':
      reshape(multires);
      break;
    case 'applyBase': {
      // Only the base mesh takes the sculpted shape (prefix
      // extraction through every level below sculpt); intermediate
      // and higher levels keep their exact stored shape.
      if (multires.sculptLevel === 0) throw new Error('Apply base needs a sculpt level above 0');
      const sculpt = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
      const base = multires.levels[0] as BlenderMultiresLevel;
      base.vertices = sculpt.vertices.slice(0, base.vertices.length).map((v) => [...v] as Vec3);
      break;
    }
    case 'rebuildSubdivisions':
      rebuildSubdivisions(multires);
      break;
    case 'unsubdivide': {
      const current = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
      const lower = unsubdivideLevel(current);
      if (!lower) {
        throw new Error('Current topology is not a subdivision; cannot unsubdivide');
      }
      multires.levels.splice(multires.sculptLevel, 0, lower);
      multires.sculptLevel += 1;
      multires.previewLevel += 1;
      multires.renderLevel += 1;
      break;
    }
    case 'setSculptLevel':
    case 'setPreviewLevel':
    case 'setRenderLevel': {
      const target = Math.round(clamp(level ?? multires.sculptLevel, 0, top));
      if (operator === 'setSculptLevel') multires.sculptLevel = target;
      if (operator === 'setPreviewLevel') multires.previewLevel = target;
      if (operator === 'setRenderLevel') multires.renderLevel = target;
      break;
    }
  }
  return meshFromLevel(mesh, multires, multires.sculptLevel);
}
