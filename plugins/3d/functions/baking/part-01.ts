/** Part 1 of 2 — split from ../baking.ts; entry re-exports all parts. */
import { MAX_IMAGE_SIZE } from '../images';
import { defaultMaterial, hexToLinear } from '../materials';
import { primitiveMesh } from '../primitive-mesh';
import type {
  BlenderImageColorSpace,
  BlenderMaterial,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  Vec2,
  Vec3,
} from '../scene-types';
import { activeWorld, evaluateLight, evaluateWorld } from '../worlds';

export const BAKE_TYPES = [
  'combined',
  'diffuse',
  'glossy',
  'transmission',
  'emission',
  'environment',
  'shadow',
  'ao',
  'normal',
  'roughness',
  'metallic',
  'uv',
  'position',
  'vectorDisplacement',
] as const;
export type BakeType = (typeof BAKE_TYPES)[number];

export interface BakeTypeInfo {
  type: BakeType;
  label: string;
  colorSpace: BlenderImageColorSpace;
  description: string;
}

export const BAKE_TYPE_CATALOGUE: BakeTypeInfo[] = [
  {
    type: 'combined',
    label: 'Combined',
    colorSpace: 'sRGB',
    description: 'Diffuse + glossy + transmission + emission with direct light, shadow and AO.',
  },
  {
    type: 'diffuse',
    label: 'Diffuse',
    colorSpace: 'sRGB',
    description: 'Diffuse colour with optional direct/indirect light passes.',
  },
  {
    type: 'glossy',
    label: 'Glossy',
    colorSpace: 'sRGB',
    description: 'Specular reflection contribution (GGX lobe, roughness-scaled).',
  },
  {
    type: 'transmission',
    label: 'Transmission',
    colorSpace: 'sRGB',
    description: 'Transmitted light through transmissive materials.',
  },
  {
    type: 'emission',
    label: 'Emission',
    colorSpace: 'sRGB',
    description: 'Emission colour × strength, unlit.',
  },
  {
    type: 'environment',
    label: 'Environment',
    colorSpace: 'sRGB',
    description: 'Environment gradient reflected by surface normal.',
  },
  {
    type: 'shadow',
    label: 'Shadow',
    colorSpace: 'nonColor',
    description: 'Direct-light visibility (1 = lit, 0 = shadowed).',
  },
  {
    type: 'ao',
    label: 'Ambient Occlusion',
    colorSpace: 'nonColor',
    description: 'Hemisphere occlusion from scene geometry.',
  },
  {
    type: 'normal',
    label: 'Normal',
    colorSpace: 'nonColor',
    description: 'Tangent-space normal map (multires high level when present).',
  },
  {
    type: 'roughness',
    label: 'Roughness',
    colorSpace: 'nonColor',
    description: 'Evaluated roughness as greyscale data.',
  },
  {
    type: 'metallic',
    label: 'Metallic',
    colorSpace: 'nonColor',
    description: 'Evaluated metallic as greyscale data.',
  },
  {
    type: 'uv',
    label: 'UV',
    colorSpace: 'nonColor',
    description: 'UV coordinates as red/green channels.',
  },
  {
    type: 'position',
    label: 'Position',
    colorSpace: 'nonColor',
    description: 'World position normalised to the object bounds.',
  },
  {
    type: 'vectorDisplacement',
    label: 'Vector Displacement',
    colorSpace: 'nonColor',
    description: 'Displacement vector (multires delta or shader displacement), 0.5-centred.',
  },
];

export interface BakeSettings {
  type: BakeType;
  width: number;
  height: number;
  /** Dilation margin in pixels around UV islands. */
  margin: number;
  /** Clear the target image before baking. */
  clear: boolean;
  /** UV map name; empty = render map. */
  uvMap: string;
  /** Bake selected source objects onto the active object. */
  selectedToActive: boolean;
  /** Ray extrusion distance for selected-to-active / cage. */
  extrusion: number;
  /** Max ray distance (0 = scene diagonal). */
  rayDistance: number;
  /** Cage object id for selected-to-active, or null. */
  cageObjectId: string | null;
  /** UDIM tile (1001-based) to bake; UVs outside are skipped. */
  udimTile: number;
  passes: { direct: boolean; indirect: boolean; color: boolean };
  /** Naming pattern for bake-all: {object} {material} {type} {tile}. */
  namingPattern: string;
}

export const DEFAULT_BAKE_SETTINGS: BakeSettings = {
  type: 'combined',
  width: 256,
  height: 256,
  margin: 16,
  clear: true,
  uvMap: '',
  selectedToActive: false,
  extrusion: 0,
  rayDistance: 0,
  cageObjectId: null,
  udimTile: 1001,
  passes: { direct: true, indirect: true, color: true },
  namingPattern: '{object}_{type}',
};

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
export const clamp01 = (v: number) => clamp(v, 0, 1);

export function normalizeBakeSettings(value: unknown): BakeSettings {
  const raw = (value ?? {}) as Partial<BakeSettings>;
  const passes = (raw.passes ?? {}) as Partial<BakeSettings['passes']>;
  return {
    type: BAKE_TYPES.includes(raw.type as BakeType) ? (raw.type as BakeType) : 'combined',
    width: Math.round(clamp(raw.width ?? 256, 16, MAX_IMAGE_SIZE)),
    height: Math.round(clamp(raw.height ?? 256, 16, MAX_IMAGE_SIZE)),
    margin: Math.round(clamp(raw.margin ?? 16, 0, 64)),
    clear: raw.clear !== false,
    uvMap: typeof raw.uvMap === 'string' ? raw.uvMap.slice(0, 100) : '',
    selectedToActive: raw.selectedToActive === true,
    extrusion: clamp(raw.extrusion ?? 0, 0, 100),
    rayDistance: clamp(raw.rayDistance ?? 0, 0, 1000),
    cageObjectId:
      typeof raw.cageObjectId === 'string' && raw.cageObjectId ? raw.cageObjectId : null,
    udimTile: Math.round(clamp(raw.udimTile ?? 1001, 1001, 1100)),
    passes: {
      direct: passes.direct !== false,
      indirect: passes.indirect !== false,
      color: passes.color !== false,
    },
    namingPattern:
      typeof raw.namingPattern === 'string' && raw.namingPattern.trim()
        ? raw.namingPattern.slice(0, 200)
        : '{object}_{type}',
  };
}

export function bakeImageName(
  pattern: string,
  vars: { object: string; material: string; type: BakeType; tile: number },
): string {
  const name = pattern
    .replaceAll('{object}', vars.object)
    .replaceAll('{material}', vars.material)
    .replaceAll('{type}', vars.type)
    .replaceAll('{tile}', String(vars.tile))
    .replace(/[^\w .()-]+/g, '_')
    .trim();
  return name || `${vars.object}_${vars.type}`;
}

// --- vector helpers -------------------------------------------------
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize3 = (a: Vec3): Vec3 => {
  const len = length(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const mul3 = (a: Vec3, b: Vec3): Vec3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

export function rotateEuler(v: Vec3, rotation: Vec3): Vec3 {
  const [rx, ry, rz] = rotation;
  let [x, y, z] = v;
  // XYZ intrinsic, matching the viewport transform order.
  let c = Math.cos(rx);
  let s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry);
  s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rz);
  s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}

export interface WorldMesh {
  object: BlenderObject;
  mesh: BlenderMesh;
  positions: Vec3[];
  normals: Vec3[];
}

export function objectMesh(object: BlenderObject): BlenderMesh | null {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}

export function worldMesh(object: BlenderObject): WorldMesh | null {
  const mesh = objectMesh(object);
  if (!mesh || !mesh.faces.length) return null;
  const { position, rotation, scale } = object.transform;
  const positions = mesh.vertices.map((v) =>
    add(position, rotateEuler([v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]], rotation)),
  );
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = positions[face[0] as number] as Vec3;
      const b = positions[face[i] as number] as Vec3;
      const c = positions[face[i + 1] as number] as Vec3;
      const n = cross(sub(b, a), sub(c, a));
      for (const idx of [face[0] as number, face[i] as number, face[i + 1] as number]) {
        const acc = normals[idx] as Vec3;
        normals[idx] = [acc[0] + n[0], acc[1] + n[1], acc[2] + n[2]];
      }
    }
  }
  return { object, mesh, positions, normals: normals.map(normalize3) };
}

// --- occlusion BVH --------------------------------------------------
export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  min: Vec3;
  max: Vec3;
  centroid: Vec3;
}
export interface BvhNode {
  min: Vec3;
  max: Vec3;
  left?: BvhNode;
  right?: BvhNode;
  triangles?: Triangle[];
}

export function buildBvh(triangles: Triangle[]): BvhNode | null {
  if (!triangles.length) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const t of triangles)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, t.min[axis] as number);
      max[axis] = Math.max(max[axis] as number, t.max[axis] as number);
    }
  if (triangles.length <= 8) return { min, max, triangles };
  const extents = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const axis = extents.indexOf(Math.max(...extents));
  const sorted = [...triangles].sort(
    (p, q) => (p.centroid[axis] as number) - (q.centroid[axis] as number),
  );
  const mid = Math.floor(sorted.length / 2);
  return {
    min,
    max,
    left: buildBvh(sorted.slice(0, mid)) as BvhNode,
    right: buildBvh(sorted.slice(mid)) as BvhNode,
  };
}

export function rayBox(origin: Vec3, dir: Vec3, min: Vec3, max: Vec3, maxDist: number): boolean {
  let tMin = 0;
  let tMax = maxDist;
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis] as number;
    const d = dir[axis] as number;
    if (Math.abs(d) < 1e-12) {
      if (o < (min[axis] as number) || o > (max[axis] as number)) return false;
      continue;
    }
    let t1 = ((min[axis] as number) - o) / d;
    let t2 = ((max[axis] as number) - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}

export function rayTriangle(origin: Vec3, dir: Vec3, t: Triangle, maxDist: number): boolean {
  const e1 = sub(t.b, t.a);
  const e2 = sub(t.c, t.a);
  const p = cross(dir, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(origin, t.a);
  const u = dot(s, p) * inv;
  if (u < -1e-9 || u > 1 + 1e-9) return false;
  const q = cross(s, e1);
  const v = dot(dir, q) * inv;
  if (v < -1e-9 || u + v > 1 + 1e-9) return false;
  const dist = dot(e2, q) * inv;
  return dist > 1e-4 && dist < maxDist;
}

export function occluded(node: BvhNode | null, origin: Vec3, dir: Vec3, maxDist: number): boolean {
  if (!node || !rayBox(origin, dir, node.min, node.max, maxDist)) return false;
  if (node.triangles) return node.triangles.some((t) => rayTriangle(origin, dir, t, maxDist));
  return (
    occluded(node.left ?? null, origin, dir, maxDist) ||
    occluded(node.right ?? null, origin, dir, maxDist)
  );
}

export function sceneTriangles(document: BlenderSceneDocument): Triangle[] {
  const triangles: Triangle[] = [];
  for (const object of document.objects) {
    if (!object.visible) continue;
    const world = worldMesh(object);
    if (!world) continue;
    for (const face of world.mesh.faces) {
      for (let i = 1; i + 1 < face.length; i++) {
        const a = world.positions[face[0] as number] as Vec3;
        const b = world.positions[face[i] as number] as Vec3;
        const c = world.positions[face[i + 1] as number] as Vec3;
        triangles.push({
          a,
          b,
          c,
          min: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
          max: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
          centroid: scale3(add(add(a, b), c), 1 / 3),
        });
      }
    }
  }
  return triangles;
}

// --- shading --------------------------------------------------------
export interface BakeLight {
  direction: Vec3; // toward the light (point/spot/area: from origin fallback)
  position: Vec3 | null;
  shadow: boolean;
  /** Colour + intensity at a shading distance (node lights,
   * slice 26, evaluate Light Falloff/IES per distance, cached). */
  sample: (distance: number) => { color: Vec3; intensity: number };
}

export function sceneLights(document: BlenderSceneDocument): BakeLight[] {
  const lights: BakeLight[] = [];
  for (const object of document.objects) {
    if (object.kind !== 'light' || !object.light || !object.visible) continue;
    const { type, shadow } = object.light;
    const cache = new Map<number, { color: Vec3; intensity: number }>();
    lights.push({
      direction: normalize3(rotateEuler([0, 0, -1], object.transform.rotation)),
      position: type === 'sun' ? null : object.transform.position,
      shadow,
      sample: (distance) => {
        const key = Math.round(distance * 20) / 20;
        let hit = cache.get(key);
        if (!hit) {
          const evaluated = evaluateLight(document, object, { distance: key });
          const energy = evaluated.energy;
          const intensity =
            type === 'sun' ? clamp(energy / (energy + 2), 0, 1.5) * 1.6 : energy / (energy + 100);
          hit = { color: evaluated.colorLinear, intensity: Math.max(0, intensity) };
          cache.set(key, hit);
        }
        return hit;
      },
    });
  }
  if (!lights.length)
    lights.push({
      direction: normalize3([0.5, 0.8, 0.6]),
      position: null,
      shadow: false,
      sample: () => ({ color: [1, 1, 1] as Vec3, intensity: 0.9 }),
    });
  return lights;
}

/** Environment radiance along the surface normal: the active
 * world (slice 26) when the scene has one, else the neutral
 * gradient. Cached per rounded normal. */
export function environmentSampler(document: BlenderSceneDocument): (normal: Vec3) => Vec3 {
  const cache = new Map<string, Vec3>();
  const hasWorld = activeWorld(document) !== null;
  return (normal) => {
    const key = normal.map((v) => Math.round(v * 10) / 10).join(',');
    let hit = cache.get(key);
    if (!hit) {
      if (hasWorld) {
        hit = evaluateWorld(document, { direction: normal, rayType: 'diffuse' }).radiance;
      } else {
        const t = clamp01(normal[1] * 0.5 + 0.5);
        hit = mix3([0.12, 0.1, 0.09], [0.55, 0.65, 0.8], t);
      }
      cache.set(key, hit);
    }
    return hit;
  };
}

export interface ShadePoint {
  uv: Vec2;
  position: Vec3;
  normal: Vec3;
  tangent: Vec3;
  vertexColor: Vec3;
  material: BlenderMaterial;
  ao: number;
}

export interface BakeResult {
  type: BakeType;
  width: number;
  height: number;
  pixels: Uint8Array;
  coverage: number;
  texelsWritten: number;
  faces: number;
  uvMap: string;
  colorSpace: BlenderImageColorSpace;
  warnings: string[];
}

export function materialForFace(
  document: BlenderSceneDocument,
  object: BlenderObject,
  mesh: BlenderMesh,
  faceIndex: number,
): BlenderMaterial {
  const slots = object.materialSlots ?? [];
  const slotIndex = mesh.faceMaterialIndices?.[faceIndex] ?? object.activeMaterialSlot ?? 0;
  const materialId = slots[slotIndex]?.materialId ?? slots.find((s) => s.materialId)?.materialId;
  return (
    (document.materials ?? []).find((m) => m.id === materialId) ??
    defaultMaterial('bake-default', 'Bake Default', {
      principled: { baseColor: hexToLinear(object.color) } as BlenderMaterial['principled'],
    })
  );
}
