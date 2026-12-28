import type { CadAppearance, CadDesign } from '../cad-types';
import { resolveAppearance } from './materials';
import type { CadRenderScene } from './render-types';

/**
 * Server render engine (Fusion parity §15): deterministic software
 * rasterizer over the kernel recompute mesh. Physical appearance
 * (§10 colour/roughness/metalness/reflectivity/opacity, per-face
 * overrides), procedural environment lighting (gradient sky + key
 * light, custom image sampled to a gradient server-side), ground
 * shadow catcher + planar reflections, focal-length camera with
 * depth-of-field post blur, transparent background, supersampling.
 * Decals/canvases render as textured quads when the server supplies
 * decoded pixels. Pure: identical inputs give identical pixels, so
 * agents and the panel see the same render.
 */

export interface CadRenderEnvironment {
  id: string;
  name: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  ground: [number, number, number];
  keyDirection: [number, number, number];
  keyColor: [number, number, number];
  keyIntensity: number;
  ambient: number;
}

const env = (
  id: string,
  name: string,
  skyTop: [number, number, number],
  skyHorizon: [number, number, number],
  ground: [number, number, number],
  keyDirection: [number, number, number],
  keyColor: [number, number, number],
  keyIntensity: number,
  ambient: number,
): CadRenderEnvironment => ({
  id,
  name,
  skyTop,
  skyHorizon,
  ground,
  keyDirection,
  keyColor,
  keyIntensity,
  ambient,
});

export const RENDER_ENVIRONMENTS: [CadRenderEnvironment, ...CadRenderEnvironment[]] = [
  env(
    'studio',
    'Studio softbox',
    [0.32, 0.34, 0.38],
    [0.72, 0.73, 0.75],
    [0.45, 0.45, 0.46],
    [0.5, -0.4, 0.75],
    [1, 0.98, 0.94],
    1.15,
    0.55,
  ),
  env(
    'outdoor',
    'Outdoor daylight',
    [0.25, 0.45, 0.85],
    [0.75, 0.85, 0.95],
    [0.35, 0.42, 0.3],
    [0.6, -0.3, 0.8],
    [1, 0.96, 0.88],
    1.5,
    0.5,
  ),
  env(
    'workshop',
    'Workshop',
    [0.2, 0.19, 0.18],
    [0.45, 0.42, 0.38],
    [0.3, 0.28, 0.26],
    [-0.4, -0.5, 0.8],
    [1, 0.9, 0.78],
    1.2,
    0.42,
  ),
  env(
    'sunset',
    'Sunset',
    [0.2, 0.25, 0.5],
    [0.98, 0.55, 0.3],
    [0.25, 0.2, 0.18],
    [0.85, -0.2, 0.25],
    [1, 0.6, 0.35],
    1.6,
    0.38,
  ),
  env(
    'dark-room',
    'Dark room',
    [0.03, 0.03, 0.04],
    [0.08, 0.08, 0.1],
    [0.05, 0.05, 0.06],
    [0.4, -0.6, 0.7],
    [0.9, 0.95, 1],
    1.8,
    0.16,
  ),
  env(
    'white-room',
    'White room',
    [0.92, 0.93, 0.95],
    [0.98, 0.98, 0.99],
    [0.9, 0.9, 0.91],
    [0.3, -0.4, 0.85],
    [1, 1, 1],
    0.9,
    0.85,
  ),
];

export const RENDER_RESOLUTION_PRESETS = [
  { preset: 'preview', width: 640, height: 400 },
  { preset: 'hd', width: 1280, height: 720 },
  { preset: 'full-hd', width: 1920, height: 1080 },
  { preset: 'square', width: 1080, height: 1080 },
  { preset: 'print-a4-150dpi', width: 1754, height: 1240 },
  { preset: '4k', width: 3840, height: 2160 },
];

export function defaultRenderScene(id = 'scene-1', name = 'Render scene'): CadRenderScene {
  return {
    id,
    name,
    environmentId: 'studio',
    environmentRotation: 0,
    exposure: 1,
    backgroundVisible: true,
    ground: { enabled: true, shadowCatcher: true, reflections: true, offsetMm: 0 },
    camera: {
      azimuthDeg: 35,
      elevationDeg: 24,
      distanceScale: 3.2,
      focalLengthMm: 50,
      focusScale: 1,
      aperture: 16,
    },
    resolution: { preset: 'hd', width: 1280, height: 720 },
    transparentBackground: false,
    samples: 1,
  };
}

export function normalizeRenderScene(scene: CadRenderScene): CadRenderScene {
  const base = defaultRenderScene(scene.id || 'scene-1', scene.name || 'Render scene');
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  return {
    ...base,
    ...scene,
    environmentRotation: clamp(scene.environmentRotation, -360, 360, 0),
    exposure: clamp(scene.exposure, 0.05, 8, 1),
    ground: {
      ...base.ground,
      ...scene.ground,
      offsetMm: clamp(scene.ground?.offsetMm ?? 0, 0, 10000, 0),
    },
    camera: {
      azimuthDeg: clamp(scene.camera?.azimuthDeg ?? 35, -720, 720, 35),
      elevationDeg: clamp(scene.camera?.elevationDeg ?? 24, -89, 89, 24),
      distanceScale: clamp(scene.camera?.distanceScale ?? 3.2, 1.05, 30, 3.2),
      focalLengthMm: clamp(scene.camera?.focalLengthMm ?? 50, 8, 400, 50),
      focusScale: clamp(scene.camera?.focusScale ?? 1, 0.1, 10, 1),
      aperture: clamp(scene.camera?.aperture ?? 16, 0.7, 64, 16),
    },
    resolution: {
      preset: scene.resolution?.preset ?? 'custom',
      width: Math.round(clamp(scene.resolution?.width ?? 1280, 16, 4096, 1280)),
      height: Math.round(clamp(scene.resolution?.height ?? 720, 16, 4096, 720)),
    },
    samples: Math.round(clamp(scene.samples ?? 1, 1, 3, 1)),
  };
}

/** Vertical field of view (degrees) for a 24 mm-high sensor. */
export function focalLengthToFovDeg(focalLengthMm: number): number {
  return (2 * Math.atan(12 / Math.max(1, focalLengthMm)) * 180) / Math.PI;
}

type Vec3 = [number, number, number];

/** Numeric index read: out-of-range reads as 0, so this renderer is
 * clean under noUncheckedIndexedAccess. */
const num = (values: ArrayLike<number>, index: number): number => values[index] ?? 0;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

export function hexToRgb(hex: string): Vec3 {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [0.7, 0.7, 0.7];
  const value = Number.parseInt(match[1] ?? '', 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export interface CadRenderTexture {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface CadRenderInput {
  mesh: { positions: number[]; indices: number[] };
  design: CadDesign;
  scene: CadRenderScene;
  /** Decoded decal/canvas pixels by id (server-supplied). */
  textures?: Record<string, CadRenderTexture> | undefined;
  /** Custom environment gradient sampled from the uploaded image. */
  customEnvironment?: CadRenderEnvironment | undefined;
  /** Animation overrides: global opacity + explode scale about centre. */
  opacityScale?: number | undefined;
  explodeScale?: number | undefined;
  /** Extra model rotation (turntable/animation), degrees around Z. */
  modelRotationDeg?: number | undefined;
  /** Trail line segments in model space. */
  trailSegments?: Array<[Vec3 | undefined, Vec3]> | undefined;
}

export interface CadRenderResult {
  width: number;
  height: number;
  rgba: Uint8Array;
  triangles: number;
  environmentName: string;
}

function environmentFor(input: CadRenderInput): CadRenderEnvironment {
  if (input.scene.environmentId === 'custom' && input.customEnvironment)
    return input.customEnvironment;
  return (
    RENDER_ENVIRONMENTS.find((entry) => entry.id === input.scene.environmentId) ??
    RENDER_ENVIRONMENTS[0]
  );
}

function rotateZ(point: Vec3, degrees: number): Vec3 {
  if (!degrees) return point;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [point[0] * cos - point[1] * sin, point[0] * sin + point[1] * cos, point[2]];
}

/**
 * Rasterize the mesh. `onProgress` is called per row band so server
 * jobs report progress and can cancel between bands (return false).
 */
export async function renderCadScene(
  input: CadRenderInput,
  onProgress?: (fraction: number) => boolean | Promise<boolean>,
): Promise<CadRenderResult> {
  const scene = normalizeRenderScene(input.scene);
  const environment = environmentFor(input);
  const samples = scene.samples;
  const width = scene.resolution.width * samples;
  const height = scene.resolution.height * samples;
  const positions = input.mesh.positions;
  const indices = input.mesh.indices;

  // Model bounds / centre.
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] ?? 0, positions[i + axis] ?? 0);
      max[axis] = Math.max(max[axis] ?? 0, positions[i + axis] ?? 0);
      min[axis] = Math.min(num(min, axis), num(positions, i + axis));
      max[axis] = Math.max(num(max, axis), num(positions, i + axis));
    }
  if (!Number.isFinite(min[0])) {
    min[0] = min[1] = min[2] = -25;
    max[0] = max[1] = max[2] = 25;
  }
  const centre: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const radius = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
  const groundZ = min[2] - scene.ground.offsetMm;

  // Camera basis.
  const az = (scene.camera.azimuthDeg * Math.PI) / 180;
  const el = (scene.camera.elevationDeg * Math.PI) / 180;
  const distance = radius * scene.camera.distanceScale;
  const eye: Vec3 = [
    centre[0] + distance * Math.cos(el) * Math.sin(az),
    centre[1] - distance * Math.cos(el) * Math.cos(az),
    centre[2] + distance * Math.sin(el),
  ];
  const forward = norm(sub(centre, eye));
  const right = norm(cross(forward, [0, 0, 1]));
  const up = cross(right, forward);
  const fovRad = (focalLengthToFovDeg(scene.camera.focalLengthMm) * Math.PI) / 180;
  const focalPx = height / 2 / Math.tan(fovRad / 2);

  const project = (point: Vec3): { x: number; y: number; depth: number } | null => {
    const rel = sub(point, eye);
    const depth = dot(rel, forward);
    if (depth <= radius * 0.01) return null;
    return {
      x: width / 2 + (dot(rel, right) / depth) * focalPx,
      y: height / 2 - (dot(rel, up) / depth) * focalPx,
      depth,
    };
  };

  const rgba = new Float32Array(width * height * 4);
  const depthBuffer = new Float32Array(width * height).fill(Infinity);

  // Background gradient (environment rotation shifts the horizon hue
  // blend; background hidden or transparent leaves alpha 0).
  const rotationShift = Math.sin((scene.environmentRotation * Math.PI) / 180) * 0.08;
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(1, height - 1);
    const horizonAt = 0.62 + rotationShift;
    const top = environment.skyTop;
    const horizon = environment.skyHorizon;
    const ground = environment.ground;
    const colour: Vec3 =
      t < horizonAt
        ? [
            top[0] + (horizon[0] - top[0]) * (t / horizonAt),
            top[1] + (horizon[1] - top[1]) * (t / horizonAt),
            top[2] + (horizon[2] - top[2]) * (t / horizonAt),
          ]
        : [
            horizon[0] + (ground[0] - horizon[0]) * ((t - horizonAt) / (1 - horizonAt)),
            horizon[1] + (ground[1] - horizon[1]) * ((t - horizonAt) / (1 - horizonAt)),
            horizon[2] + (ground[2] - horizon[2]) * ((t - horizonAt) / (1 - horizonAt)),
          ];
    const show = scene.backgroundVisible && !scene.transparentBackground;
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      rgba[offset] = show ? colour[0] : 0;
      rgba[offset + 1] = show ? colour[1] : 0;
      rgba[offset + 2] = show ? colour[2] : 0;
      rgba[offset + 3] = show ? 1 : 0;
    }
  }

  const keyDir = norm(rotateZ(environment.keyDirection, scene.environmentRotation));
  const explode = input.explodeScale ?? 0;
  const transformPoint = (raw: Vec3): Vec3 => {
    let point: Vec3 = [
      centre[0] + (raw[0] - centre[0]) * (1 + explode),
      centre[1] + (raw[1] - centre[1]) * (1 + explode),
      raw[2] + (raw[2] - centre[2]) * explode,
    ];
    if (input.modelRotationDeg) {
      const rotated = rotateZ(sub(point, centre), input.modelRotationDeg);
      point = [centre[0] + rotated[0], centre[1] + rotated[1], centre[2] + rotated[2]];
    }
    return point;
  };

  const shade = (appearance: CadAppearance, normal: Vec3, viewDir: Vec3): Vec3 => {
    const base = hexToRgb(appearance.color);
    const diffuse = Math.max(0, dot(normal, keyDir));
    const half = norm([keyDir[0] + viewDir[0], keyDir[1] + viewDir[1], keyDir[2] + viewDir[2]]);
    const shininess = 8 + (1 - appearance.roughness) ** 2 * 220;
    const specular =
      Math.max(0, dot(normal, half)) ** shininess *
      (0.04 + appearance.reflectivity * 0.5) *
      environment.keyIntensity;
    const fresnel = (1 - Math.max(0, dot(normal, viewDir))) ** 3;
    const envReflect = fresnel * appearance.reflectivity * (0.25 + appearance.metalness * 0.75);
    const sky: Vec3 = [
      environment.skyHorizon[0] * envReflect,
      environment.skyHorizon[1] * envReflect,
      environment.skyHorizon[2] * envReflect,
    ];
    const metalTint = appearance.metalness;
    return [0, 1, 2].map((channel) => {
      const lit =
        (base[channel] ?? 0) *
          (environment.ambient * (0.55 + 0.45 * Math.max(0, normal[2])) +
            diffuse *
              environment.keyIntensity *
              (environment.keyColor[channel] ?? 0) *
              (1 - metalTint * 0.55)) +
        specular * (environment.keyColor[channel] ?? 0) * (1 - metalTint) +
        specular * (base[channel] ?? 0) * metalTint * 2 +
        (sky[channel] ?? 0) * (metalTint > 0.5 ? (base[channel] ?? 0) * 1.6 : 1);
      return lit;
    }) as Vec3;
    const channel = (index: number) =>
      num(base, index) *
        (environment.ambient * (0.55 + 0.45 * Math.max(0, normal[2])) +
          diffuse *
            environment.keyIntensity *
            num(environment.keyColor, index) *
            (1 - metalTint * 0.55)) +
      specular * num(environment.keyColor, index) * (1 - metalTint) +
      specular * num(base, index) * metalTint * 2 +
      num(sky, index) * (metalTint > 0.5 ? num(base, index) * 1.6 : 1);
    return [channel(0), channel(1), channel(2)];
  };

  type ScreenPoint = { x: number; y: number; depth: number };
  interface ScreenTri {
    points: [ScreenPoint, ScreenPoint, ScreenPoint];
    points: [
      { x: number; y: number; depth: number },
    ];
    colour: Vec3;
    alpha: number;
    uv?: Array<[number | undefined, number]> | undefined;
    texture?: CadRenderTexture | undefined;
  }
  const triangles: ScreenTri[] = [];
  const bodyAppearance = resolveAppearance(input.design);
  const opacityScale = input.opacityScale ?? 1;

  const pushTriangle = (
    world: [Vec3, Vec3, Vec3],
    appearance: CadAppearance,
    alphaScale: number,
    uv?: Array<[number | undefined, number]> | undefined,
    texture?: CadRenderTexture | undefined,
  ) => {
    const projected = world.map(project);
    if (projected.some((point) => !point)) return;
    const normal = norm(cross(sub(world[1], world[0]), sub(world[2], world[0])));
    const centroid: Vec3 = [
      (world[0][0] + world[1][0] + world[2][0]) / 3,
      (world[0][1] + world[1][1] + world[2][1]) / 3,
      (world[0][2] + world[1][2] + world[2][2]) / 3,
    ];
    const viewDir = norm(sub(eye, centroid));
    const facing =
      dot(normal, viewDir) >= 0 ? normal : ([-normal[0], -normal[1], -normal[2]] as Vec3);
    triangles.push({
      points: projected as [ScreenPoint, ScreenPoint, ScreenPoint],
      points: projected as ScreenTri['points'],
      colour: shade(appearance, facing, viewDir),
      alpha: (appearance.opacity ?? 1) * alphaScale * opacityScale,
      uv,
      texture,
    });
  };

  const vertex = (index: number): Vec3 =>
    transformPoint([
      positions[index * 3] ?? 0,
      positions[index * 3 + 1] ?? 0,
      positions[index * 3 + 2] ?? 0,
    ]);

  // Ground reflection: mirrored mesh, dimmed, drawn first.
  const meshTriangles: Array<[Vec3, Vec3, Vec3]> = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    meshTriangles.push([
      vertex(indices[i] ?? 0),
      vertex(indices[i + 1] ?? 0),
      vertex(indices[i + 2] ?? 0),
      vertex(num(indices, i)),
      vertex(num(indices, i + 1)),
      vertex(num(indices, i + 2)),
    ]);
  }
  if (scene.ground.enabled && scene.ground.reflections) {
    for (const tri of meshTriangles) {
      const mirrored = tri.map((point) => [point[0], point[1], 2 * groundZ - point[2]] as Vec3) as [
        Vec3,
        Vec3,
        Vec3,
      ];
      pushTriangle(mirrored, bodyAppearance, 0.22);
    }
  }
  meshTriangles.forEach((tri, triIndex) => {
    const faceAppearanceId = input.design.faceAppearanceIds?.[String(triIndex)];
    const appearance = faceAppearanceId
      ? resolveAppearance({ ...input.design, bodyAppearanceId: faceAppearanceId })
      : bodyAppearance;
    pushTriangle(tri, appearance, 1);
  });

  // Decals + canvases as textured quads.
  const quad = (
    centrePoint: Vec3,
    normalIn: Vec3,
    widthMm: number,
    heightMm: number,
    rotationDeg: number,
    opacity: number,
    texture?: CadRenderTexture | undefined,
    fallback: CadAppearance = bodyAppearance,
  ) => {
    const normal = norm(normalIn);
    const tangent0 = norm(cross(Math.abs(normal[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], normal));
    const bitangent0 = cross(normal, tangent0);
    const rad = (rotationDeg * Math.PI) / 180;
    const tangent: Vec3 = [
      tangent0[0] * Math.cos(rad) + bitangent0[0] * Math.sin(rad),
      tangent0[1] * Math.cos(rad) + bitangent0[1] * Math.sin(rad),
      tangent0[2] * Math.cos(rad) + bitangent0[2] * Math.sin(rad),
    ];
    const bitangent = cross(normal, tangent);
    const corner = (u: number, v: number): Vec3 => [
      centrePoint[0] + tangent[0] * u * widthMm + bitangent[0] * v * heightMm + normal[0] * 0.05,
      centrePoint[1] + tangent[1] * u * widthMm + bitangent[1] * v * heightMm + normal[1] * 0.05,
      centrePoint[2] + tangent[2] * u * widthMm + bitangent[2] * v * heightMm + normal[2] * 0.05,
    ];
    const appearance: CadAppearance = { ...fallback, opacity };
    pushTriangle(
      [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5)],
      appearance,
      1,
      [
        [0, 1],
        [1, 1],
        [1, 0],
      ],
      texture,
    );
    pushTriangle(
      [corner(-0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)],
      appearance,
      1,
      [
        [0, 1],
        [1, 0],
        [0, 0],
      ],
      texture,
    );
  };
  for (const decal of input.design.decals ?? []) {
    const texture = input.textures?.[decal.id];
    const aspect = texture ? texture.height / Math.max(1, texture.width) : 0.75;
    quad(
      transformPoint(decal.position),
      decal.normal,
      decal.scale,
      decal.scale * aspect,
      decal.rotation,
      decal.opacity,
      texture,
      { ...bodyAppearance, color: '#d97706' },
    );
  }
  for (const canvas of input.design.canvases ?? []) {
    if (canvas.visible === false) continue;
    const texture = input.textures?.[canvas.id];
    const aspect = texture ? texture.height / Math.max(1, texture.width) : 0.75;
    const normal: Vec3 =
      canvas.plane === 'XY' ? [0, 0, 1] : canvas.plane === 'XZ' ? [0, -1, 0] : [1, 0, 0];
    quad(
      transformPoint(canvas.origin),
      normal,
      canvas.width,
      canvas.width * aspect,
      0,
      canvas.opacity,
      texture,
      { ...bodyAppearance, color: '#64748b' },
    );
  }

  // Shadow catcher: project triangles along the key light onto ground.
  const shadow = new Float32Array(width * height);
  if (scene.ground.enabled && scene.ground.shadowCatcher && keyDir[2] > 0.05) {
    for (const tri of meshTriangles) {
      const projected = tri.map((point) => {
        const t = (point[2] - groundZ) / keyDir[2];
        return project([point[0] - keyDir[0] * t, point[1] - keyDir[1] * t, groundZ]);
      });
      if (projected.some((point) => !point)) continue;
      rasterize(
        projected as [
          { x: number; y: number; depth: number },
          { x: number; y: number; depth: number },
          { x: number; y: number; depth: number },
        ],
        width,
        height,
        (x, y) => {
          shadow[y * width + x] = Math.max(shadow[y * width + x] ?? 0, 0.42);
        },
      );
      rasterize(projected as ScreenTri['points'], width, height, (x, y) => {
        shadow[y * width + x] = Math.max(num(shadow, y * width + x), 0.42);
      });
    }
  }

  // Rasterize with depth test; alpha blends over background/reflection.
  triangles.sort(
    (a, b) =>
      b.points[0].depth +
      b.points[1].depth +
      b.points[2].depth -
      (a.points[0].depth + a.points[1].depth + a.points[2].depth),
  );
  const total = Math.max(1, triangles.length);
  for (let index = 0; index < triangles.length; index++) {
    const tri = triangles[index]!;
    const tri = triangles[index];
    if (!tri) continue;
    rasterize(tri.points, width, height, (x, y, bary) => {
      const depth =
        tri.points[0].depth * bary[0] +
        tri.points[1].depth * bary[1] +
        tri.points[2].depth * bary[2];
      const pixel = y * width + x;
      if (depth > (depthBuffer[pixel] ?? 0) + 1e-6 && tri.alpha >= 0.999) return;
      if (tri.alpha >= 0.999) depthBuffer[pixel] = Math.min(depthBuffer[pixel] ?? 0, depth);
      if (depth > num(depthBuffer, pixel) + 1e-6 && tri.alpha >= 0.999) return;
      if (tri.alpha >= 0.999) depthBuffer[pixel] = Math.min(num(depthBuffer, pixel), depth);
      let colour = tri.colour;
      if (tri.texture && tri.uv) {
        const [uv0, uv1, uv2] = tri.uv;
        const u =
          (uv0?.[0] ?? 0) * (bary[0] ?? 0) +
          (uv1?.[0] ?? 0) * (bary[1] ?? 0) +
          (uv2?.[0] ?? 0) * (bary[2] ?? 0);
        const v =
          (uv0?.[1] ?? 0) * (bary[0] ?? 0) +
          (uv1?.[1] ?? 0) * (bary[1] ?? 0) +
          (uv2?.[1] ?? 0) * (bary[2] ?? 0);
        const tx = Math.min(tri.texture.width - 1, Math.max(0, Math.floor(u * tri.texture.width)));
        const ty = Math.min(
          tri.texture.height - 1,
          Math.max(0, Math.floor(v * tri.texture.height)),
        );
        const offset = (ty * tri.texture.width + tx) * 4;
        const texAlpha = (tri.texture.rgba[offset + 3] ?? 255) / 255;
        colour = [
          ((tri.texture.rgba[offset] ?? 0) / 255) * (0.35 + (colour[0] ?? 0)),
          ((tri.texture.rgba[offset + 1] ?? 0) / 255) * (0.35 + (colour[1] ?? 0)),
          ((tri.texture.rgba[offset + 2] ?? 0) / 255) * (0.35 + (colour[2] ?? 0)),
        ];
        blendPixel(rgba, pixel, colour, tri.alpha * texAlpha, depth, depthBuffer);
        return;
      }
      blendPixel(rgba, pixel, colour, tri.alpha, depth, depthBuffer);
    });
    if (onProgress && index % 256 === 0) {
      const keepGoing = await onProgress(index / total);
      if (keepGoing === false) throw new Error('render cancelled');
    }
  }

  // Apply ground shadow where no model pixel covers it.
  for (let pixel = 0; pixel < width * height; pixel++) {
    if (
      (shadow[pixel] ?? 0) > 0 &&
      depthBuffer[pixel] === Infinity &&
      (rgba[pixel * 4 + 3] ?? 0) > 0
    ) {
      const factor = 1 - (shadow[pixel] ?? 0);
      rgba[pixel * 4] = (rgba[pixel * 4] ?? 0) * factor;
      rgba[pixel * 4 + 1] = (rgba[pixel * 4 + 1] ?? 0) * factor;
      rgba[pixel * 4 + 2] = (rgba[pixel * 4 + 2] ?? 0) * factor;
      num(shadow, pixel) > 0 &&
      num(depthBuffer, pixel) === Infinity &&
      num(rgba, pixel * 4 + 3) > 0
      const factor = 1 - num(shadow, pixel);
      rgba[pixel * 4] = num(rgba, pixel * 4) * factor;
      rgba[pixel * 4 + 1] = num(rgba, pixel * 4 + 1) * factor;
      rgba[pixel * 4 + 2] = num(rgba, pixel * 4 + 2) * factor;
    }
  }

  // Trail lines (animation): bright segments over the render.
  for (const [from, to] of input.trailSegments ?? []) {
    if (!from) continue;
    const a = project(transformPoint(from));
    const b = project(transformPoint(to));
    if (!a || !b) continue;
    const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let step = 0; step <= steps; step++) {
      const x = Math.round(a.x + ((b.x - a.x) * step) / steps);
      const y = Math.round(a.y + ((b.y - a.y) * step) / steps);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const offset = (y * width + x) * 4;
      rgba[offset] = 0.98;
      rgba[offset + 1] = 0.45;
      rgba[offset + 2] = 0.1;
      rgba[offset + 3] = 1;
    }
  }

  // Depth of field: blur grows with |depth - focus| / aperture.
  if (scene.camera.aperture < 16) {
    applyDepthOfField(
      rgba,
      depthBuffer,
      width,
      height,
      distance * scene.camera.focusScale,
      scene.camera.aperture,
    );
  }

  // Exposure + tone map + downsample supersampling.
  const outWidth = scene.resolution.width;
  const outHeight = scene.resolution.height;
  const out = new Uint8Array(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y++)
    for (let x = 0; x < outWidth; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy++)
        for (let sx = 0; sx < samples; sx++) {
          const offset = ((y * samples + sy) * width + x * samples + sx) * 4;
          r += rgba[offset] ?? 0;
          g += rgba[offset + 1] ?? 0;
          b += rgba[offset + 2] ?? 0;
          a += rgba[offset + 3] ?? 0;
          r += num(rgba, offset);
          g += num(rgba, offset + 1);
          b += num(rgba, offset + 2);
          a += num(rgba, offset + 3);
        }
      const count = samples * samples;
      const offset = (y * outWidth + x) * 4;
      const tone = (value: number) => {
        const exposed = (value / count) * scene.exposure;
        const mapped = exposed / (1 + exposed * 0.35);
        return Math.round(Math.min(1, Math.max(0, mapped)) ** (1 / 1.6) * 255);
      };
      out[offset] = tone(r);
      out[offset + 1] = tone(g);
      out[offset + 2] = tone(b);
      out[offset + 3] = Math.round(Math.min(1, a / count) * 255);
    }

  return {
    width: outWidth,
    height: outHeight,
    rgba: out,
    triangles: meshTriangles.length,
    environmentName: environment.name,
  };
}

function blendPixel(
  rgba: Float32Array,
  pixel: number,
  colour: Vec3,
  alpha: number,
  depth: number,
  depthBuffer: Float32Array,
) {
  const offset = pixel * 4;
  const clamped = Math.min(1, Math.max(0, alpha));
  if (clamped >= 0.999) {
    rgba[offset] = colour[0];
    rgba[offset + 1] = colour[1];
    rgba[offset + 2] = colour[2];
    rgba[offset + 3] = 1;
    return;
  }
  if (depth > (depthBuffer[pixel] ?? 0) + 1e-6) return;
  rgba[offset] = colour[0] * clamped + (rgba[offset] ?? 0) * (1 - clamped);
  rgba[offset + 1] = colour[1] * clamped + (rgba[offset + 1] ?? 0) * (1 - clamped);
  rgba[offset + 2] = colour[2] * clamped + (rgba[offset + 2] ?? 0) * (1 - clamped);
  rgba[offset + 3] = Math.min(1, (rgba[offset + 3] ?? 0) + clamped);
  if (depth > num(depthBuffer, pixel) + 1e-6) return;
  rgba[offset] = colour[0] * clamped + num(rgba, offset) * (1 - clamped);
  rgba[offset + 1] = colour[1] * clamped + num(rgba, offset + 1) * (1 - clamped);
  rgba[offset + 2] = colour[2] * clamped + num(rgba, offset + 2) * (1 - clamped);
  rgba[offset + 3] = Math.min(1, num(rgba, offset + 3) + clamped);
}

function rasterize(
  points: [
    { x: number; y: number; depth: number },
    { x: number; y: number; depth: number },
    { x: number; y: number; depth: number },
  ],
  width: number,
  height: number,
  plot: (x: number, y: number, bary: [number, number, number]) => void,
) {
  const [a, b, c] = points;
  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  const denominator = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
  if (Math.abs(denominator) < 1e-9) return;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / denominator;
      const w1 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / denominator;
      const w2 = 1 - w0 - w1;
      if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
      plot(x, y, [w0, w1, w2]);
    }
}

function applyDepthOfField(
  rgba: Float32Array,
  depthBuffer: Float32Array,
  width: number,
  height: number,
  focusDepth: number,
  aperture: number,
) {
  const source = new Float32Array(rgba);
  const strength = Math.min(1, 2.8 / aperture);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const depth = depthBuffer[pixel] ?? 0;
      const depth = depthBuffer[pixel] ?? Infinity;
      if (!Number.isFinite(depth)) continue;
      const coc = Math.min(1, Math.abs(depth - focusDepth) / Math.max(1, focusDepth)) * strength;
      if (coc < 0.04) continue;
      const blurRadius = Math.max(1, Math.round(coc * 6));
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let dy = -blurRadius; dy <= blurRadius; dy += blurRadius)
        for (let dx = -blurRadius; dx <= blurRadius; dx += blurRadius) {
          const sx = Math.min(width - 1, Math.max(0, x + dx));
          const sy = Math.min(height - 1, Math.max(0, y + dy));
          const offset = (sy * width + sx) * 4;
          r += source[offset] ?? 0;
          g += source[offset + 1] ?? 0;
          b += source[offset + 2] ?? 0;
          r += num(source, offset);
          g += num(source, offset + 1);
          b += num(source, offset + 2);
          count++;
        }
      const offset = pixel * 4;
      const mix = Math.min(0.85, coc);
      rgba[offset] = (source[offset] ?? 0) * (1 - mix) + (r / count) * mix;
      rgba[offset + 1] = (source[offset + 1] ?? 0) * (1 - mix) + (g / count) * mix;
      rgba[offset + 2] = (source[offset + 2] ?? 0) * (1 - mix) + (b / count) * mix;
      rgba[offset] = num(source, offset) * (1 - mix) + (r / count) * mix;
      rgba[offset + 1] = num(source, offset + 1) * (1 - mix) + (g / count) * mix;
      rgba[offset + 2] = num(source, offset + 2) * (1 - mix) + (b / count) * mix;
    }
}

/** Turntable camera azimuths for a frame count (full 360° loop). */
export function turntableAzimuths(frames: number, startDeg = 35): number[] {
  const count = Math.max(1, Math.min(360, Math.round(frames)));
  return Array.from({ length: count }, (_, index) => startDeg + (360 * index) / count);
}
