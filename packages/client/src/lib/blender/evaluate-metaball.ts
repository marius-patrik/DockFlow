import type {
  BlenderMesh,
  BlenderMetaball,
  BlenderMetaballElement,
  BlenderObject,
  BlenderSceneDocument,
  BlenderTransform,
  MetaballElementType,
  Vec3,
} from './scene-types';

/** Metaball evaluation (slice 8, .agents/requirements/blender-editor.md §5):
 * implicit field summed over elements, polygonised with marching
 * tetrahedra. Authoritative on the server; the viewport echoes the
 * same evaluation locally. Field of one element at normalised
 * distance q from its core shape (q = 1 at the influence radius):
 *   f = sign * (1 - q^2) ^ stiffness   for q < 1, else 0
 * The surface is the threshold isosurface of the summed field, so
 * nearby elements blend and negative elements carve. */

export function defaultMetaballElement(
  type: MetaballElementType,
  co: Vec3 = [0, 0, 0],
): BlenderMetaballElement {
  return {
    type,
    co,
    rotation: [0, 0, 0],
    radius: 1,
    stiffness: 2,
    size:
      type === 'capsule'
        ? [0, 0, 0.6]
        : type === 'plane'
          ? [0.6, 0.6, 0]
          : type === 'ellipsoid'
            ? [1, 0.6, 0.6]
            : type === 'cube'
              ? [0.4, 0.4, 0.4]
              : [0, 0, 0],
    negative: false,
  };
}

export function defaultMetaball(type: MetaballElementType = 'ball'): BlenderMetaball {
  return {
    elements: [defaultMetaballElement(type)],
    threshold: 0.6,
    resolution: 0.08,
    renderResolution: 0.04,
    display: 'mesh',
  };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Euler XYZ rotation matrix rows. */
function rotationRows(rotation: Vec3): [Vec3, Vec3, Vec3] {
  const [cx, cy, cz] = rotation.map(Math.cos) as Vec3;
  const [sx, sy, sz] = rotation.map(Math.sin) as Vec3;
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}

function rotate(rotation: Vec3, v: Vec3): Vec3 {
  const rows = rotationRows(rotation);
  return [dot(rows[0], v), dot(rows[1], v), dot(rows[2], v)];
}

function rotateInverse(rotation: Vec3, v: Vec3): Vec3 {
  const rows = rotationRows(rotation);
  return [
    rows[0][0] * v[0] + rows[1][0] * v[1] + rows[2][0] * v[2],
    rows[0][1] * v[0] + rows[1][1] * v[1] + rows[2][1] * v[2],
    rows[0][2] * v[0] + rows[1][2] * v[1] + rows[2][2] * v[2],
  ];
}

/** Normalised distance q from the element core shape (element-local
 * point, already centred). q < 1 is inside the influence volume. */
function normalisedDistance(element: BlenderMetaballElement, local: Vec3): number {
  const radius = Math.max(element.radius, 1e-6);
  const [x, y, z] = local;
  const [sx, sy, sz] = element.size;
  switch (element.type) {
    case 'ball':
      return Math.hypot(x, y, z) / radius;
    case 'capsule': {
      const half = Math.abs(sz);
      const clampedZ = Math.max(-half, Math.min(half, z));
      return Math.hypot(x, y, z - clampedZ) / radius;
    }
    case 'plane': {
      const dx = Math.max(Math.abs(x) - Math.abs(sx), 0);
      const dy = Math.max(Math.abs(y) - Math.abs(sy), 0);
      return Math.hypot(dx, dy, z) / radius;
    }
    case 'ellipsoid':
      return Math.hypot(
        x / (radius * Math.max(Math.abs(sx), 1e-6)),
        y / (radius * Math.max(Math.abs(sy), 1e-6)),
        z / (radius * Math.max(Math.abs(sz), 1e-6)),
      );
    case 'cube': {
      const dx = Math.max(Math.abs(x) - Math.abs(sx), 0);
      const dy = Math.max(Math.abs(y) - Math.abs(sy), 0);
      const dz = Math.max(Math.abs(z) - Math.abs(sz), 0);
      return Math.hypot(dx, dy, dz) / radius;
    }
  }
}

export function metaballElementField(element: BlenderMetaballElement, point: Vec3): number {
  const local = rotateInverse(element.rotation, sub(point, element.co));
  const q = normalisedDistance(element, local);
  if (q >= 1) return 0;
  const value = (1 - q * q) ** Math.max(element.stiffness, 0.01);
  return element.negative ? -value : value;
}

export function metaballField(elements: BlenderMetaballElement[], point: Vec3): number {
  let total = 0;
  for (const element of elements) total += metaballElementField(element, point);
  return total;
}

/** Influence bounds of one element (centre ± core extent + radius). */
function elementBounds(element: BlenderMetaballElement): { min: Vec3; max: Vec3 } {
  const extent =
    element.type === 'ellipsoid'
      ? ((Math.max(...element.size.map(Math.abs)) * element.radius) as number)
      : Math.max(...element.size.map(Math.abs)) + element.radius;
  return {
    min: [element.co[0] - extent, element.co[1] - extent, element.co[2] - extent],
    max: [element.co[0] + extent, element.co[1] + extent, element.co[2] + extent],
  };
}

export function metaballBounds(elements: BlenderMetaballElement[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const element of elements) {
    const bounds = elementBounds(element);
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, bounds.min[axis] as number);
      max[axis] = Math.max(max[axis] as number, bounds.max[axis] as number);
    }
  }
  return { min, max };
}

const MAX_GRID_POINTS = 1_200_000;

/** Polygonise the threshold isosurface. `cellSize` is the requested
 * grid step; it is raised when the grid would exceed the point cap,
 * and the effective step is reported by metaballStatistics. */
export function evaluateMetaballMesh(
  metaball: BlenderMetaball,
  cellSize: number = metaball.resolution,
  elements: BlenderMetaballElement[] = metaball.elements,
): BlenderMesh | null {
  if (elements.length === 0) return null;
  const { min, max } = metaballBounds(elements);
  let step = Math.max(cellSize, 1e-4);
  const dims = (): Vec3 =>
    [0, 1, 2].map((axis) =>
      Math.max(2, Math.ceil(((max[axis] as number) - (min[axis] as number)) / step) + 1),
    ) as Vec3;
  let [nx, ny, nz] = dims();
  while (nx * ny * nz > MAX_GRID_POINTS) {
    step *= 1.25;
    [nx, ny, nz] = dims();
  }
  const threshold = metaball.threshold;
  // Prepared elements: inverse-rotation rows computed once, not per
  // grid point (the field is sampled up to ~1M times).
  const prepared = elements.map((element) => ({
    element,
    rows:
      element.rotation[0] === 0 && element.rotation[1] === 0 && element.rotation[2] === 0
        ? null
        : rotationRows(element.rotation),
  }));
  const fieldAt = (point: Vec3): number => {
    let total = 0;
    for (const { element, rows } of prepared) {
      const centred = sub(point, element.co);
      const local: Vec3 = rows
        ? [
            rows[0][0] * centred[0] + rows[1][0] * centred[1] + rows[2][0] * centred[2],
            rows[0][1] * centred[0] + rows[1][1] * centred[1] + rows[2][1] * centred[2],
            rows[0][2] * centred[0] + rows[1][2] * centred[1] + rows[2][2] * centred[2],
          ]
        : centred;
      const q = normalisedDistance(element, local);
      if (q < 1) {
        const value = (1 - q * q) ** Math.max(element.stiffness, 0.01);
        total += element.negative ? -value : value;
      }
    }
    return total;
  };
  const values = new Float32Array(nx * ny * nz);
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        values[index(i, j, k)] = fieldAt([min[0] + i * step, min[1] + j * step, min[2] + k * step]);
      }
    }
  }

  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const edgeVertex = new Map<string, number>();
  const pointAt = (i: number, j: number, k: number): Vec3 => [
    min[0] + i * step,
    min[1] + j * step,
    min[2] + k * step,
  ];
  // Welded isosurface vertex on the grid edge between two corners.
  const crossing = (a: [number, number, number], b: [number, number, number]): number => {
    const keyA = index(...a);
    const keyB = index(...b);
    const key = keyA < keyB ? `${keyA}:${keyB}` : `${keyB}:${keyA}`;
    const existing = edgeVertex.get(key);
    if (existing !== undefined) return existing;
    const va = values[keyA] as number;
    const vb = values[keyB] as number;
    const t = Math.abs(vb - va) < 1e-12 ? 0.5 : (threshold - va) / (vb - va);
    const pa = pointAt(...a);
    const pb = pointAt(...b);
    vertices.push([
      pa[0] + (pb[0] - pa[0]) * t,
      pa[1] + (pb[1] - pa[1]) * t,
      pa[2] + (pb[2] - pa[2]) * t,
    ]);
    const id = vertices.length - 1;
    edgeVertex.set(key, id);
    return id;
  };

  type Corner = [number, number, number];
  // Orient a triangle so its normal points down the field gradient
  // (out of the material), which also handles negative-element
  // cavities where "away from inside corners" is ambiguous.
  const orient = (tri: number[]): number[] => {
    const [p0, p1, p2] = tri.map((v) => vertices[v] as Vec3) as [Vec3, Vec3, Vec3];
    const ab = sub(p1, p0);
    const ac = sub(p2, p0);
    const normal: Vec3 = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];
    const centroid: Vec3 = [
      (p0[0] + p1[0] + p2[0]) / 3,
      (p0[1] + p1[1] + p2[1]) / 3,
      (p0[2] + p1[2] + p2[2]) / 3,
    ];
    const eps = step * 0.5;
    const gradient: Vec3 = [0, 1, 2].map((axis) => {
      const plus = [...centroid] as Vec3;
      const minus = [...centroid] as Vec3;
      plus[axis] = (plus[axis] as number) + eps;
      minus[axis] = (minus[axis] as number) - eps;
      return fieldAt(plus) - fieldAt(minus);
    }) as Vec3;
    return dot(normal, gradient) > 0 ? ([tri[0], tri[2], tri[1]] as number[]) : tri;
  };
  const polygoniseTet = (corners: [Corner, Corner, Corner, Corner]) => {
    const inside = corners.map((c) => (values[index(...c)] as number) >= threshold);
    const count = inside.filter(Boolean).length;
    if (count === 0 || count === 4) return;
    const cross = (a: number, b: number) => crossing(corners[a] as Corner, corners[b] as Corner);
    if (count === 1 || count === 3) {
      const pivot = inside.indexOf(count === 1);
      const others = [0, 1, 2, 3].filter((i) => i !== pivot);
      faces.push(orient(others.map((other) => cross(pivot, other))));
      return;
    }
    const inIdx = [0, 1, 2, 3].filter((i) => inside[i]);
    const outIdx = [0, 1, 2, 3].filter((i) => !inside[i]);
    const [a, b] = inIdx as [number, number];
    const [c, d] = outIdx as [number, number];
    const ac = cross(a, c);
    const ad = cross(a, d);
    const bc = cross(b, c);
    const bd = cross(b, d);
    faces.push(orient([ac, bc, bd]), orient([ac, bd, ad]));
  };

  // Six tetrahedra around the (0,0,0)-(1,1,1) diagonal of each cell.
  const tets: [number, number, number, number][] = [
    [0, 1, 3, 7],
    [0, 1, 5, 7],
    [0, 4, 5, 7],
    [0, 4, 6, 7],
    [0, 2, 6, 7],
    [0, 2, 3, 7],
  ];
  const cornerOffset: Corner[] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        for (const tet of tets) {
          polygoniseTet(
            tet.map((corner) => {
              const offset = cornerOffset[corner] as Corner;
              return [i + offset[0], j + offset[1], k + offset[2]] as Corner;
            }) as [Corner, Corner, Corner, Corner],
          );
        }
      }
    }
  }
  if (faces.length === 0) return null;
  return { vertices, faces, shadeSmooth: true };
}

/** Family name: the prefix before the first dot (Blender rule). */
export function metaballFamilyName(objectName: string): string {
  const dotIndex = objectName.indexOf('.');
  return dotIndex > 0 ? objectName.slice(0, dotIndex) : objectName;
}

function applyTransform(transform: BlenderTransform, point: Vec3): Vec3 {
  const scaled: Vec3 = [
    point[0] * transform.scale[0],
    point[1] * transform.scale[1],
    point[2] * transform.scale[2],
  ];
  const rotated = rotate(transform.rotation, scaled);
  return [
    rotated[0] + transform.position[0],
    rotated[1] + transform.position[1],
    rotated[2] + transform.position[2],
  ];
}

function invertTransform(transform: BlenderTransform, point: Vec3): Vec3 {
  const unrotated = rotateInverse(transform.rotation, sub(point, transform.position));
  return [
    unrotated[0] / (transform.scale[0] || 1),
    unrotated[1] / (transform.scale[1] || 1),
    unrotated[2] / (transform.scale[2] || 1),
  ];
}

const meanScale = (transform: BlenderTransform): number =>
  (Math.abs(transform.scale[0]) + Math.abs(transform.scale[1]) + Math.abs(transform.scale[2])) / 3;

export interface MetaballFamily {
  basis: BlenderObject;
  /** Every family element expressed in the basis object's local space. */
  elements: BlenderMetaballElement[];
  memberIds: string[];
}

/** Resolve the family an object belongs to. The basis is the member
 * with the shortest name (ties: first in document order); it owns the
 * threshold/resolution/display and the rendered surface. Element
 * centres are carried through world space into basis-local space and
 * radii rescaled by the mean-scale ratio; element orientation keeps
 * its own rotation (object rotation of non-basis members moves their
 * centres but does not reorient their cores). */
export function metaballFamily(
  document: BlenderSceneDocument,
  object: BlenderObject,
): MetaballFamily | null {
  if (object.kind !== 'metaball' || !object.metaball) return null;
  const family = metaballFamilyName(object.name);
  const members = document.objects.filter(
    (candidate) =>
      candidate.kind === 'metaball' &&
      candidate.metaball &&
      metaballFamilyName(candidate.name) === family,
  );
  const basis = [...members].sort((a, b) => a.name.length - b.name.length)[0] as BlenderObject;
  const elements: BlenderMetaballElement[] = [];
  const ordered = [basis, ...members.filter((member) => member.id !== basis.id)];
  for (const member of ordered) {
    const scaleRatio = meanScale(member.transform) / (meanScale(basis.transform) || 1);
    for (const element of member.metaball?.elements ?? []) {
      if (member.id === basis.id) {
        elements.push(element);
      } else {
        const world = applyTransform(member.transform, element.co);
        elements.push({
          ...element,
          co: invertTransform(basis.transform, world),
          radius: element.radius * scaleRatio,
          size: element.size.map((value) => value * scaleRatio) as Vec3,
        });
      }
    }
  }
  return { basis, elements, memberIds: members.map((member) => member.id) };
}

/** Evaluated family mesh for the basis object; null for non-basis
 * members (they render as element helpers) and empty fields. */
export function evaluateMetaballFamilyMesh(
  document: BlenderSceneDocument,
  object: BlenderObject,
  render = false,
): BlenderMesh | null {
  const family = metaballFamily(document, object);
  if (!family || family.basis.id !== object.id || !object.metaball) return null;
  return evaluateMetaballMesh(
    object.metaball,
    render ? object.metaball.renderResolution : object.metaball.resolution,
    family.elements,
  );
}

export type MetaballOperator =
  | { type: 'addElement'; elementType: MetaballElementType; co?: Vec3 }
  | { type: 'deleteElement'; elementIndex: number }
  | { type: 'duplicateElement'; elementIndex: number }
  | { type: 'setElementType'; elementIndex: number; elementType: MetaballElementType }
  | { type: 'moveElement'; elementIndex: number; co: Vec3 };

export function applyMetaballOperator(
  metaball: BlenderMetaball,
  operator: MetaballOperator,
): BlenderMetaball {
  const elements = metaball.elements.map((element) => ({ ...element }));
  const requireElement = (index: number): BlenderMetaballElement => {
    const element = elements[index];
    if (!element) throw new Error(`No metaball element at index ${index}`);
    return element;
  };
  switch (operator.type) {
    case 'addElement':
      elements.push(defaultMetaballElement(operator.elementType, operator.co ?? [0.8, 0, 0]));
      break;
    case 'deleteElement':
      requireElement(operator.elementIndex);
      if (elements.length === 1) throw new Error('A metaball keeps at least one element');
      elements.splice(operator.elementIndex, 1);
      break;
    case 'duplicateElement': {
      const source = requireElement(operator.elementIndex);
      elements.push({
        ...source,
        co: [source.co[0] + 0.5, source.co[1], source.co[2]],
      });
      break;
    }
    case 'setElementType': {
      const element = requireElement(operator.elementIndex);
      const fresh = defaultMetaballElement(operator.elementType, element.co);
      elements[operator.elementIndex] = {
        ...fresh,
        radius: element.radius,
        negative: element.negative,
      };
      break;
    }
    case 'moveElement':
      requireElement(operator.elementIndex).co = operator.co;
      break;
  }
  return { ...metaball, elements };
}

export interface MetaballStatistics {
  elements: number;
  negativeElements: number;
  threshold: number;
  vertices: number;
  faces: number;
  volume: number;
  surfaceArea: number;
  bounds: { min: Vec3; max: Vec3 };
  /** Field value at each element centre (blend strength readout). */
  centreField: number[];
}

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
