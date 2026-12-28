import type {
  BlenderGreasePencil,
  BlenderGreasePencilEffectType,
  BlenderGreasePencilKeyframe,
  BlenderGreasePencilLayer,
  BlenderGreasePencilMaterial,
  BlenderGreasePencilModifier,
  BlenderGreasePencilModifierType,
  BlenderGreasePencilPoint,
  BlenderGreasePencilPreset,
  BlenderGreasePencilStroke,
  BlenderSceneDocument,
  Vec3,
} from './scene-types';

/** Grease Pencil engine (slice 32, §14): data-blocks, brushes,
 * drawing/eraser/sculpt/paint strokes, layers, materials,
 * keyframes + interpolation + onion skinning, modifiers, shader
 * effects, SVG/convert. Pure + deterministic; contract
 * docs/plans/blender-grease-pencil.md. */

export const GREASE_PENCIL_CATALOGUE = {
  presets: ['blank', 'stroke', 'monkey', 'lineArt'],
  brushes: [
    'pencil',
    'pen',
    'ink',
    'marker',
    'airbrush',
    'chalk',
    'fill',
    'eraserPoint',
    'eraserStroke',
    'eraserSoft',
  ],
  sculptBrushes: [
    'smooth',
    'thickness',
    'strength',
    'grab',
    'push',
    'twist',
    'pinch',
    'randomize',
    'clone',
  ],
  placements: ['view', 'cursor', 'surface', 'origin'],
  blendModes: ['regular', 'hardLight', 'add', 'subtract', 'multiply', 'divide'],
  keyframeTypes: ['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold'],
  strokeStyles: ['solid', 'texture', 'dots', 'dashes'],
  fillStyles: ['solid', 'gradient', 'texture', 'hatch'],
  modifiers: [
    'array',
    'build',
    'colour',
    'dash',
    'envelope',
    'hook',
    'lattice',
    'length',
    'lineArt',
    'mirror',
    'multiply',
    'noise',
    'offset',
    'opacity',
    'outline',
    'simplify',
    'smooth',
    'subdivision',
    'textureMapping',
    'thickness',
    'timeOffset',
    'tint',
    'weightAngle',
    'weightProximity',
  ],
  effects: ['blur', 'flip', 'glow', 'pixelate', 'rim', 'shadow', 'swirl', 'wave'],
} as const;

export type GreasePencilBrush = (typeof GREASE_PENCIL_CATALOGUE.brushes)[number];
export type GreasePencilSculptBrush = (typeof GREASE_PENCIL_CATALOGUE.sculptBrushes)[number];

export interface GreasePencilBrushSettings {
  radius: number;
  strength: number;
  hardness: number;
  aspect: number;
  angle: number;
  jitter: number;
  stabilizer: number;
  pressureCurve: 'linear' | 'soft' | 'hard';
}

export const GREASE_PENCIL_BRUSHES: Record<GreasePencilBrush, GreasePencilBrushSettings> = {
  pencil: {
    radius: 0.02,
    strength: 0.8,
    hardness: 0.6,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0.3,
    pressureCurve: 'soft',
  },
  pen: {
    radius: 0.015,
    strength: 1,
    hardness: 1,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0.5,
    pressureCurve: 'linear',
  },
  ink: {
    radius: 0.03,
    strength: 1,
    hardness: 0.9,
    aspect: 0.7,
    angle: 0.6,
    jitter: 0,
    stabilizer: 0.4,
    pressureCurve: 'hard',
  },
  marker: {
    radius: 0.06,
    strength: 0.5,
    hardness: 0.4,
    aspect: 0.5,
    angle: 0,
    jitter: 0,
    stabilizer: 0.2,
    pressureCurve: 'linear',
  },
  airbrush: {
    radius: 0.12,
    strength: 0.25,
    hardness: 0.1,
    aspect: 1,
    angle: 0,
    jitter: 0.02,
    stabilizer: 0.1,
    pressureCurve: 'soft',
  },
  chalk: {
    radius: 0.05,
    strength: 0.7,
    hardness: 0.3,
    aspect: 1,
    angle: 0,
    jitter: 0.01,
    stabilizer: 0.15,
    pressureCurve: 'soft',
  },
  fill: {
    radius: 0.02,
    strength: 1,
    hardness: 1,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0.3,
    pressureCurve: 'linear',
  },
  eraserPoint: {
    radius: 0.05,
    strength: 1,
    hardness: 1,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0,
    pressureCurve: 'linear',
  },
  eraserStroke: {
    radius: 0.05,
    strength: 1,
    hardness: 1,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0,
    pressureCurve: 'linear',
  },
  eraserSoft: {
    radius: 0.08,
    strength: 0.5,
    hardness: 0.2,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0,
    pressureCurve: 'soft',
  },
};

let counter = 0;
const uid = (prefix: string) => {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
};
const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
const clone = <T>(value: T): T => structuredClone(value);
/** Deterministic hash noise in [-1, 1]. */
const noise = (seed: number, index: number) => {
  const x = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

export function defaultGreasePencilMaterial(name = 'Material'): BlenderGreasePencilMaterial {
  return {
    id: uid('gp-material'),
    name,
    showStroke: true,
    strokeColor: [0, 0, 0, 1],
    strokeStyle: 'solid',
    showFill: true,
    fillColor: [0.8, 0.2, 0.2, 1],
    fillStyle: 'solid',
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  GreasePencilBrush,
  GreasePencilBrushKind,
  GreasePencilFrame,
  GreasePencilLayer,
  GreasePencilMaterial,
  GreasePencilPoint,
  GreasePencilStroke,
  Vec2,
  Vec3,
} from './scene-types';
import { identityTransform } from './scene-types';

/** Grease Pencil 2D core (slice 36, §14; contract
 * docs/plans/blender-grease-pencil.md). Pure + deterministic:
 * server operators mutate the document, the panel/viewport echo
 * evaluateGreasePencil with the same engine. */

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Seeded hash in [0,1), same family as particles/geometry nodes. */
function seeded(seed: number, index: number, salt: number): number {
  let h = (seed * 374761393 + index * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export const GREASE_PENCIL_BRUSHES: GreasePencilBrushKind[] = [
  'pencil',
  'pen',
  'ink',
  'marker',
  'airbrush',
  'chalk',
  'fill',
  'eraserPoint',
  'eraserStroke',
  'eraserSoft',
];

export function defaultGreasePencilBrush(kind: GreasePencilBrushKind): GreasePencilBrush {
  const base: GreasePencilBrush = {
    kind,
    radius: 0.05,
    strength: 1,
    hardness: 0.8,
    aspect: 1,
    angle: 0,
    jitter: 0,
    stabilizer: 0,
    pressureCurve: 1,
    seed: 0,
  };
  if (kind === 'pencil')
    return { ...base, radius: 0.03, strength: 0.7, hardness: 0.5, jitter: 0.2 };
  if (kind === 'pen') return { ...base, radius: 0.02, hardness: 1 };
  if (kind === 'ink') return { ...base, radius: 0.04, stabilizer: 0.5 };
  if (kind === 'marker') return { ...base, radius: 0.08, strength: 0.6, aspect: 0.4, angle: 0.6 };
  if (kind === 'airbrush')
    return { ...base, radius: 0.15, strength: 0.3, hardness: 0.1, jitter: 0.6 };
  if (kind === 'chalk') return { ...base, radius: 0.06, strength: 0.8, hardness: 0.3, jitter: 0.8 };
  if (kind === 'fill') return { ...base, radius: 0.1 };
  return { ...base, radius: 0.1 };
}

export function defaultGreasePencilMaterial(name = 'Material'): GreasePencilMaterial {
  return {
    id: nextId('gp-material'),
    name,
    stroke: { show: true, color: [0, 0, 0], alpha: 1, style: 'solid' },
    fill: {
      show: true,
      color: [0.8, 0.2, 0.2],
      alpha: 1,
      style: 'solid',
      hatchAngle: Math.PI / 4,
      hatchSpacing: 0.1,
    },
    holdout: false,
    selfOverlap: true,
  };
}

function point(position: Vec3, radius = 0.02, opacity = 1): BlenderGreasePencilPoint {
  return {
    position: [...position],
    radius,
    opacity,
    rotation: 0,
    uv: [0, 0],
    color: [0, 0, 0, 1],
    weight: 0,
  };
}

function strokeFrom(
  materialId: string,
  positions: Vec3[],
  options: { cyclic?: boolean; fill?: boolean; radius?: number } = {},
): BlenderGreasePencilStroke {
  return {
    id: uid('gp-stroke'),
    materialId,
    cyclic: options.cyclic ?? false,
    capStart: 'round',
    capEnd: 'round',
    selected: false,
    fill: options.fill ?? false,
    points: positions.map((position, index) => {
      const entry = point(position, options.radius ?? 0.02);
      entry.uv = [positions.length > 1 ? index / (positions.length - 1) : 0, 0];
      return entry;
    }),
  };
}

function circlePositions(center: Vec3, radius: number, segments = 24): Vec3[] {
  return Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2;
    return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius, center[2]];
  });
}

export function createGreasePencil(
  preset: BlenderGreasePencilPreset,
  document?: BlenderSceneDocument,
  name?: string,
): BlenderGreasePencil {
  const material = defaultGreasePencilMaterial();
  const strokes: BlenderGreasePencilStroke[] = [];
  if (preset === 'stroke') {
    strokes.push(
      strokeFrom(material.id, [
        [-1, 0, 0],
        [-0.3, 0.6, 0],
        [0.4, -0.4, 0],
        [1, 0.3, 0],
      ]),
    );
  } else if (preset === 'monkey') {
    strokes.push(strokeFrom(material.id, circlePositions([0, 0, 0], 1), { cyclic: true }));
    strokes.push(
      strokeFrom(material.id, circlePositions([-1.05, 0.25, 0], 0.32), { cyclic: true }),
    );
    strokes.push(strokeFrom(material.id, circlePositions([1.05, 0.25, 0], 0.32), { cyclic: true }));
    strokes.push(
      strokeFrom(material.id, circlePositions([-0.35, 0.25, 0], 0.14), {
        cyclic: true,
        fill: true,
      }),
    );
    strokes.push(
      strokeFrom(material.id, circlePositions([0.35, 0.25, 0], 0.14), { cyclic: true, fill: true }),
    );
    strokes.push(
      strokeFrom(material.id, [
        [-0.45, -0.45, 0],
        [0, -0.65, 0],
        [0.45, -0.45, 0],
      ]),
    );
  } else if (preset === 'lineArt' && document) {
    strokes.push(...lineArtStrokes(document, material.id));
  }
  const layer: BlenderGreasePencilLayer = {
    id: uid('gp-layer'),
function strokeFromPoints(
  points: Vec3[],
  materialId: string,
  options: { cyclic?: boolean; fill?: boolean; radius?: number } = {},
): GreasePencilStroke {
  return {
    id: nextId('gp-stroke'),
    materialId,
    cyclic: options.cyclic ?? false,
    caps: 'round',
    fill: options.fill ?? false,
    depthOrder: 0,
    points: points.map((co, i) => ({
      co,
      radius: options.radius ?? 0.05,
      opacity: 1,
      rotation: 0,
      uv: [points.length > 1 ? i / (points.length - 1) : 0, 0] as Vec2,
      pressure: 1,
    })),
  };
}

export type GreasePencilPreset = 'blank' | 'stroke' | 'monkey' | 'lineArt';

export function defaultGreasePencil(preset: GreasePencilPreset = 'blank'): BlenderGreasePencil {
  const material = defaultGreasePencilMaterial();
  const strokes: GreasePencilStroke[] = [];
  if (preset === 'stroke') {
    strokes.push(
      strokeFromPoints(
        [
          [-1, 0, 0],
          [-0.3, 0.6, 0],
          [0.4, 0.2, 0],
          [1, 0.8, 0],
        ],
        material.id,
      ),
    );
  } else if (preset === 'monkey') {
    // Stylised Suzanne outline: head ring + ears + muzzle.
    const ring = (cx: number, cy: number, r: number, n = 24): Vec3[] =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, 0] as Vec3;
      });
    strokes.push(strokeFromPoints(ring(0, 0, 1), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(-1.05, 0.35, 0.35, 16), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(1.05, 0.35, 0.35, 16), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(0, -0.35, 0.5, 20), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(-0.35, 0.35, 0.12, 12), material.id, { cyclic: true }));
    strokes.push(strokeFromPoints(ring(0.35, 0.35, 0.12, 12), material.id, { cyclic: true }));
  }
  const layer: GreasePencilLayer = {
    id: nextId('gp-layer'),
    name: 'Lines',
    hide: false,
    lock: false,
    opacity: 1,
    blendMode: 'regular',
    maskLayerIds: [],
    invertMask: false,
    parentBone: '',
    useInViewLayer: true,
    onionSkinning: true,
    keyframes: [
      { frame: 1, type: 'keyframe', blank: strokes.length === 0, selected: true, strokes },
    ],
  };
  return {
    id: uid('grease-pencil'),
    name: name || (preset === 'monkey' ? 'Monkey' : 'Grease Pencil'),
    parentObjectId: null,
    parentBone: '',
    useInViewLayer: true,
    lineChange: false,
    onionSkin: true,
    frames: [{ frame: 1, type: 'keyframe', strokes }],
  };
  return {
    layers: [layer],
    materials: [material],
    activeLayerId: layer.id,
    activeMaterialId: material.id,
    drawSettings: {
      placement: 'view',
      depthOrder: '3d',
      alignToView: false,
      addCaps: true,
      autoMerge: false,
      pinMaterial: false,
      interpolate: false,
    },
    onionSkinning: {
      enabled: false,
      before: 1,
      after: 1,
      opacity: 0.5,
      beforeColor: [0.2, 0.8, 0.2],
      afterColor: [0.8, 0.2, 0.2],
      ghostTypes: ['keyframe', 'breakdown', 'extreme'],
    },
    layers: [layer],
    materials: [material],
    modifiers: [],
    effects: [],
  };
}

/** Scene line art: projected XY bounds rectangle per visible object. */
export function lineArtStrokes(
  document: BlenderSceneDocument,
  materialId: string,
  creaseAngle = 0,
): BlenderGreasePencilStroke[] {
  const strokes: BlenderGreasePencilStroke[] = [];
  for (const object of document.objects) {
    if (!object.visible || object.kind === 'camera' || object.kind === 'light') continue;
    const [x, y, z] = object.transform.position;
    const [sx, sy] = object.transform.scale;
    const halfX = Math.max(0.1, Math.abs(sx)) * (1 + creaseAngle * 0);
    const halfY = Math.max(0.1, Math.abs(sy));
    strokes.push(
      strokeFrom(
        materialId,
        [
          [x - halfX, y - halfY, z],
          [x + halfX, y - halfY, z],
          [x + halfX, y + halfY, z],
          [x - halfX, y + halfY, z],
        ],
        { cyclic: true, radius: 0.01 },
      ),
    );
  }
  return strokes;
}

function normalizePoint(raw: Partial<BlenderGreasePencilPoint>): BlenderGreasePencilPoint {
  const position = Array.isArray(raw.position) ? raw.position : [0, 0, 0];
  const color = Array.isArray(raw.color) ? raw.color : [0, 0, 0, 1];
  return {
    position: [finite(position[0], 0), finite(position[1], 0), finite(position[2], 0)],
    radius: clamp(finite(raw.radius, 0.02), 0.0001, 10),
    opacity: clamp(finite(raw.opacity, 1), 0, 1),
    rotation: finite(raw.rotation, 0),
    uv: [finite(raw.uv?.[0], 0), finite(raw.uv?.[1], 0)],
    color: [
      clamp(finite(color[0], 0), 0, 1),
      clamp(finite(color[1], 0), 0, 1),
      clamp(finite(color[2], 0), 0, 1),
      clamp(finite(color[3], 1), 0, 1),
    ],
    weight: clamp(finite(raw.weight, 0), 0, 1),
  };
}

export function normalizeGreasePencils(document: BlenderSceneDocument): BlenderGreasePencil[] {
  const list = Array.isArray(document.greasePencils) ? document.greasePencils : [];
  const seen = new Set<string>();
  for (const gp of list) {
    gp.id = gp.id && !seen.has(gp.id) ? gp.id : uid('grease-pencil');
    seen.add(gp.id);
    gp.name = String(gp.name || 'Grease Pencil').slice(0, 200);
    const base = createGreasePencil('blank');
    gp.drawSettings = { ...base.drawSettings, ...(gp.drawSettings ?? {}) };
    gp.onionSkinning = { ...base.onionSkinning, ...(gp.onionSkinning ?? {}) };
    gp.onionSkinning.before = clamp(Math.round(finite(gp.onionSkinning.before, 1)), 0, 10);
    gp.onionSkinning.after = clamp(Math.round(finite(gp.onionSkinning.after, 1)), 0, 10);
    gp.onionSkinning.opacity = clamp(finite(gp.onionSkinning.opacity, 0.5), 0, 1);
    gp.materials =
      Array.isArray(gp.materials) && gp.materials.length > 0
        ? gp.materials
        : [defaultGreasePencilMaterial()];
    for (const material of gp.materials) {
      material.id = material.id || uid('gp-material');
      material.name = String(material.name || 'Material').slice(0, 200);
    }
    if (!gp.materials.some((material) => material.id === gp.activeMaterialId)) {
      gp.activeMaterialId = gp.materials[0]?.id;
    }
    gp.layers = Array.isArray(gp.layers) ? gp.layers : [];
    for (const layer of gp.layers) {
      layer.id = layer.id || uid('gp-layer');
      layer.name = String(layer.name || 'Layer').slice(0, 200);
      layer.opacity = clamp(finite(layer.opacity, 1), 0, 1);
      layer.maskLayerIds = Array.isArray(layer.maskLayerIds) ? layer.maskLayerIds : [];
      layer.parentBone = String(layer.parentBone ?? '');
      const byFrame = new Map<number, BlenderGreasePencilKeyframe>();
      for (const keyframe of Array.isArray(layer.keyframes) ? layer.keyframes : []) {
        keyframe.frame = Math.round(finite(keyframe.frame, 1));
        keyframe.strokes = (Array.isArray(keyframe.strokes) ? keyframe.strokes : []).map(
          (stroke) => ({
            ...stroke,
            id: stroke.id || uid('gp-stroke'),
            materialId: gp.materials.some((m) => m.id === stroke.materialId)
              ? stroke.materialId
              : (gp.activeMaterialId ?? ''),
            points: (Array.isArray(stroke.points) ? stroke.points : []).map(normalizePoint),
          }),
        );
        keyframe.blank = keyframe.blank || keyframe.strokes.length === 0;
        byFrame.set(keyframe.frame, keyframe);
      }
      layer.keyframes = [...byFrame.values()].sort((a, b) => a.frame - b.frame);
    }
    if (!gp.layers.some((layer) => layer.id === gp.activeLayerId)) {
      gp.activeLayerId = gp.layers[0]?.id;
    }
    gp.modifiers = (Array.isArray(gp.modifiers) ? gp.modifiers : []).map((modifier) => ({
      ...modifier,
      id: modifier.id || uid('gp-modifier'),
      name: String(modifier.name || modifier.type || 'Modifier').slice(0, 200),
      layerId: String(modifier.layerId ?? ''),
      params: (Array.isArray(modifier.params) ? modifier.params : []).map((value) =>
        finite(value, 0),
      ),
    }));
    gp.effects = (Array.isArray(gp.effects) ? gp.effects : []).map((effect) => ({
      ...effect,
      id: effect.id || uid('gp-effect'),
      name: String(effect.name || effect.type || 'Effect').slice(0, 200),
      params: (Array.isArray(effect.params) ? effect.params : []).map((value) => finite(value, 0)),
    }));
  }
  document.greasePencils = list;
  return list;
}

function activeGp(document: BlenderSceneDocument, id?: string): BlenderGreasePencil {
  const list = normalizeGreasePencils(document);
  const gp = list.find((entry) => entry.id === id) ?? list[0];
  if (!gp) throw new Error('No grease pencil data-block; add one first');
  return gp;
}

function activeLayer(gp: BlenderGreasePencil, id?: string): BlenderGreasePencilLayer {
  const layer =
    gp.layers.find((entry) => entry.id === id) ??
    gp.layers.find((entry) => entry.id === gp.activeLayerId) ??
    gp.layers[0];
      depthOrder: 0,
      alignToView: true,
      addCaps: true,
      autoMerge: 0,
      pinMaterial: false,
    },
    onion: {
      use: true,
      before: 2,
      after: 2,
      colorBefore: [0.2, 0.6, 0.2],
      colorAfter: [0.2, 0.2, 0.8],
      opacity: 0.5,
      ghostTypes: ['keyframe', 'breakdown', 'extreme'],
    },
  };
}

export const GREASE_PENCIL_CATALOGUE = {
  brushes: GREASE_PENCIL_BRUSHES,
  presets: ['blank', 'stroke', 'monkey', 'lineArt'] as GreasePencilPreset[],
  blendModes: ['regular', 'multiply', 'add', 'subtract', 'divide'],
  placements: ['view', 'cursor', 'surface', 'origin'],
  strokeStyles: ['solid', 'texture', 'dots', 'dashes'],
  fillStyles: ['solid', 'gradient', 'texture', 'hatch'],
  // Stated status: Line Art needs the slice-37 modifier.
  lineArtStatus: 'deferred-slice-37',
};

export function normalizeGreasePencil(object: BlenderObject): BlenderGreasePencil {
  if (!object.greasePencil) object.greasePencil = defaultGreasePencil('blank');
  const data = object.greasePencil;
  if (!Array.isArray(data.layers) || data.layers.length === 0)
    data.layers = defaultGreasePencil('blank').layers;
  if (!Array.isArray(data.materials) || data.materials.length === 0)
    data.materials = [defaultGreasePencilMaterial()];
  for (const layer of data.layers) {
    layer.frames = (layer.frames ?? []).sort((a, b) => a.frame - b.frame);
    layer.maskLayerIds = layer.maskLayerIds ?? [];
    layer.opacity = clamp(layer.opacity ?? 1, 0, 1);
  }
  if (!data.layers.some((l) => l.id === data.activeLayerId))
    data.activeLayerId = data.layers[0]?.id ?? '';
  if (!data.materials.some((m) => m.id === data.activeMaterialId))
    data.activeMaterialId = data.materials[0]?.id ?? '';
  return data;
}

export function greasePencilObjects(document: BlenderSceneDocument): BlenderObject[] {
  return document.objects.filter((o) => o.kind === 'greasePencil');
}

function activeLayer(data: BlenderGreasePencil, layerId?: string): GreasePencilLayer {
  const layer = data.layers.find((l) => l.id === (layerId ?? data.activeLayerId)) ?? data.layers[0];
  if (!layer) throw new Error('Grease pencil has no layers');
  return layer;
}

/** Keyframe holding at a frame (last key at or before it). */
export function keyframeAt(
  layer: BlenderGreasePencilLayer,
  frame: number,
): BlenderGreasePencilKeyframe | null {
  let held: BlenderGreasePencilKeyframe | null = null;
  for (const keyframe of layer.keyframes) {
    if (keyframe.frame <= frame) held = keyframe;
    else break;
  }
  return held;
}

function interpolateStrokes(
  from: BlenderGreasePencilStroke[],
  to: BlenderGreasePencilStroke[],
  factor: number,
): BlenderGreasePencilStroke[] {
  if (from.length !== to.length) return clone(from);
  return from.map((stroke, strokeIndex) => {
    const target = to[strokeIndex];
    if (!target || target.points.length !== stroke.points.length) return clone(stroke);
    const copy = clone(stroke);
    copy.points = stroke.points.map((entry, index) => {
      const other = target.points[index] as BlenderGreasePencilPoint;
      return {
        ...clone(entry),
        position: entry.position.map(
          (value, axis) => value + ((other.position[axis] as number) - value) * factor,
        ) as Vec3,
        radius: entry.radius + (other.radius - entry.radius) * factor,
        opacity: entry.opacity + (other.opacity - entry.opacity) * factor,
      };
    });
    return copy;
  });
}

function centroid(strokes: BlenderGreasePencilStroke[]): Vec3 {
  let count = 0;
  const sum: Vec3 = [0, 0, 0];
  for (const stroke of strokes)
    for (const entry of stroke.points) {
      count += 1;
      sum[0] += entry.position[0];
      sum[1] += entry.position[1];
      sum[2] += entry.position[2];
    }
  return count === 0 ? [0, 0, 0] : [sum[0] / count, sum[1] / count, sum[2] / count];
}

function mapPoints(
  strokes: BlenderGreasePencilStroke[],
  fn: (entry: BlenderGreasePencilPoint, strokeIndex: number, pointIndex: number) => void,
): BlenderGreasePencilStroke[] {
  const copy = clone(strokes);
  copy.forEach((stroke, strokeIndex) => {
    stroke.points.forEach((entry, pointIndex) => {
      fn(entry, strokeIndex, pointIndex);
    });
  });
  return copy;
}

function applyModifier(
  strokes: BlenderGreasePencilStroke[],
  modifier: BlenderGreasePencilModifier,
  frame: number,
  document: BlenderSceneDocument,
  gp: BlenderGreasePencil,
): BlenderGreasePencilStroke[] {
  const p = (index: number, fallback: number) => finite(modifier.params[index], fallback);
  switch (modifier.type) {
    case 'array': {
      const count = clamp(Math.round(p(0, 2)), 1, 64);
      const offset: Vec3 = [p(1, 0.5), p(2, 0), p(3, 0)];
      const out: BlenderGreasePencilStroke[] = [];
      for (let copyIndex = 0; copyIndex < count; copyIndex += 1) {
        out.push(
          ...mapPoints(strokes, (entry) => {
            entry.position = entry.position.map(
              (value, axis) => value + (offset[axis] as number) * copyIndex,
            ) as Vec3;
          }),
        );
      }
      return out;
    }
    case 'build': {
      const start = p(0, 1);
      const end = Math.max(start + 1, p(1, 25));
      const factor = clamp((frame - start) / (end - start), 0, 1);
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        copy.points = copy.points.slice(0, Math.max(1, Math.ceil(copy.points.length * factor)));
        return copy;
      });
    }
    case 'colour':
    case 'tint': {
      const mix = clamp(p(3, 0.5), 0, 1);
      return mapPoints(strokes, (entry) => {
        entry.color = [
          entry.color[0] + (clamp(p(0, 1), 0, 1) - entry.color[0]) * mix,
          entry.color[1] + (clamp(p(1, 0), 0, 1) - entry.color[1]) * mix,
          entry.color[2] + (clamp(p(2, 0), 0, 1) - entry.color[2]) * mix,
          entry.color[3],
        ];
      });
    }
    case 'dash': {
      const dashLength = Math.max(1, Math.round(p(0, 2)));
      const gapLength = Math.max(1, Math.round(p(1, 1)));
      const out: BlenderGreasePencilStroke[] = [];
      for (const stroke of strokes) {
        let index = 0;
        while (index < stroke.points.length) {
          const segment = clone(stroke);
          segment.id = uid('gp-stroke');
          segment.cyclic = false;
          segment.points = clone(stroke.points.slice(index, index + dashLength + 1));
          if (segment.points.length > 1) out.push(segment);
          index += dashLength + gapLength;
        }
      }
      return out;
    }
    case 'envelope':
    case 'lattice':
    case 'outline': {
      const scale = p(0, modifier.type === 'outline' ? 1.1 : 1);
      const centre = centroid(strokes);
      return mapPoints(strokes, (entry) => {
        entry.position = entry.position.map(
          (value, axis) => (centre[axis] as number) + (value - (centre[axis] as number)) * scale,
        ) as Vec3;
      });
    }
    case 'hook':
    case 'offset':
      return mapPoints(strokes, (entry) => {
        entry.position = [
          entry.position[0] + p(0, 0),
          entry.position[1] + p(1, 0),
          entry.position[2] + p(2, 0),
        ];
      });
    case 'length': {
      const factor = clamp(p(0, 1), 0, 4);
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        if (factor < 1)
          copy.points = copy.points.slice(0, Math.max(1, Math.ceil(copy.points.length * factor)));
        return copy;
      });
    }
    case 'lineArt':
      return [...strokes, ...lineArtStrokes(document, gp.activeMaterialId ?? '', p(0, 0))];
    case 'mirror': {
      const axis = clamp(Math.round(p(0, 0)), 0, 2);
      const mirrored = mapPoints(strokes, (entry) => {
        entry.position[axis] = -(entry.position[axis] as number);
      });
      return p(1, 1) > 0 ? [...clone(strokes), ...mirrored] : mirrored;
    }
    case 'multiply': {
      const count = clamp(Math.round(p(0, 2)), 1, 32);
      const angleStep = p(1, Math.PI / 4);
      const centre = centroid(strokes);
      const out: BlenderGreasePencilStroke[] = [];
      for (let copyIndex = 0; copyIndex < count; copyIndex += 1) {
        const angle = angleStep * copyIndex;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        out.push(
          ...mapPoints(strokes, (entry) => {
            const dx = entry.position[0] - centre[0];
            const dy = entry.position[1] - centre[1];
            entry.position = [
              centre[0] + dx * cos - dy * sin,
              centre[1] + dx * sin + dy * cos,
              entry.position[2],
            ];
          }),
        );
      }
      return out;
    }
    case 'noise': {
      const strength = p(0, 0.05);
      const seed = p(1, 1);
      return mapPoints(strokes, (entry, strokeIndex, pointIndex) => {
        entry.position = entry.position.map(
          (value, axis) => value + noise(seed + axis, strokeIndex * 1000 + pointIndex) * strength,
        ) as Vec3;
      });
    }
    case 'opacity':
      return mapPoints(strokes, (entry) => {
        entry.opacity = clamp(entry.opacity * p(0, 0.5), 0, 1);
      });
    case 'simplify': {
      const step = Math.max(1, Math.round(p(0, 2)));
      return strokes.map((stroke) => {
        const copy = clone(stroke);
        copy.points = copy.points.filter(
          (_, index) => index % step === 0 || index === copy.points.length - 1,
        );
        return copy;
      });
    }
    case 'smooth': {
      const factor = clamp(p(0, 0.5), 0, 1);
      const iterations = clamp(Math.round(p(1, 1)), 1, 16);
      let result = clone(strokes);
      for (let iteration = 0; iteration < iterations; iteration += 1) {
        result = result.map((stroke) => {
          const copy = clone(stroke);
          copy.points = stroke.points.map((entry, index) => {
            const prev = stroke.points[Math.max(0, index - 1)] as BlenderGreasePencilPoint;
            const next = stroke.points[
              Math.min(stroke.points.length - 1, index + 1)
            ] as BlenderGreasePencilPoint;
            const smoothed = clone(entry);
            smoothed.position = entry.position.map(
              (value, axis) =>
                value +
                (((prev.position[axis] as number) + (next.position[axis] as number)) / 2 - value) *
                  factor,
            ) as Vec3;
            return smoothed;
          });
          return copy;
        });
      }
      return result;
    }
    case 'subdivision': {
      const levels = clamp(Math.round(p(0, 1)), 1, 4);
      let result = clone(strokes);
      for (let level = 0; level < levels; level += 1) {
        result = result.map((stroke) => {
          const copy = clone(stroke);
          const points: BlenderGreasePencilPoint[] = [];
          stroke.points.forEach((entry, index) => {
            points.push(clone(entry));
            const next = stroke.points[index + 1];
            if (next) {
              const mid = clone(entry);
              mid.position = entry.position.map(
                (value, axis) => (value + (next.position[axis] as number)) / 2,
              ) as Vec3;
              mid.radius = (entry.radius + next.radius) / 2;
              points.push(mid);
            }
          });
          copy.points = points;
          return copy;
        });
      }
      return result;
    }
    case 'textureMapping':
      return mapPoints(strokes, (entry) => {
        entry.uv = [entry.uv[0] + p(0, 0), entry.uv[1] + p(1, 0)];
        entry.rotation += p(2, 0);
      });
    case 'thickness':
      return mapPoints(strokes, (entry) => {
        entry.radius = clamp(entry.radius * p(0, 1.5) + p(1, 0), 0.0001, 10);
      });
    case 'timeOffset':
      return strokes; // handled by frame shift in evaluation
    case 'weightAngle':
    case 'weightProximity': {
      const centre = centroid(strokes);
      const maxDistance = Math.max(0.001, p(0, 2));
      return mapPoints(strokes, (entry) => {
        const dx = entry.position[0] - centre[0];
        const dy = entry.position[1] - centre[1];
        const factor =
          modifier.type === 'weightProximity'
            ? clamp(1 - Math.hypot(dx, dy) / maxDistance, 0, 1)
            : clamp((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2), 0, 1);
        entry.weight = factor;
        entry.radius = clamp(entry.radius * (0.25 + factor), 0.0001, 10);
      });
    }
    default:
      return strokes;
  }
/** Frame at `frame`: exact key, else the latest key at/before it
 * (hold), else the first key. Drawing targets this frame. */
function frameAt(layer: GreasePencilLayer, frame: number): GreasePencilFrame {
  let current = layer.frames[0];
  for (const key of layer.frames) {
    if (key.frame <= frame) current = key;
    else break;
  }
  if (!current) {
    current = { frame, type: 'keyframe', strokes: [] };
    layer.frames.push(current);
  }
  return current;
}

function ensureFrame(layer: GreasePencilLayer, frame: number): GreasePencilFrame {
  let key = layer.frames.find((f) => f.frame === frame);
  if (!key) {
    const source = frameAt(layer, frame);
    key = {
      frame,
      type: 'keyframe',
      strokes: structuredClone(source.strokes),
    };
    layer.frames.push(key);
    layer.frames.sort((a, b) => a.frame - b.frame);
  }
  return key;
}

export interface DrawSample {
  co: Vec3;
  pressure?: number | undefined;
}

/** Brush dab interpolation: resample the input polyline at dab
 * spacing (radius × hardness factor), apply stabilizer smoothing
 * (exponential pull toward the raw path), seeded jitter, pressure
 * curve, aspect/angle point rotation. Deterministic per seed. */
export function drawStrokePoints(
  samples: DrawSample[],
  brush: GreasePencilBrush,
): GreasePencilPoint[] {
  if (samples.length === 0) return [];
  const spacing = Math.max(0.001, brush.radius * (0.25 + brush.hardness * 0.75));
  const raw: DrawSample[] = [samples[0] as DrawSample];
  let carry = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1] as DrawSample;
    const b = samples[i] as DrawSample;
    const segment = dist(a.co, b.co);
    let travelled = spacing - carry;
    while (travelled <= segment && segment > 0) {
      const t = travelled / segment;
      raw.push({
        co: lerp3(a.co, b.co, t),
        pressure: lerp(a.pressure ?? 1, b.pressure ?? 1, t),
      });
      travelled += spacing;
    }
    carry = segment - (travelled - spacing);
  }
  const last = samples[samples.length - 1] as DrawSample;
  if (dist(raw[raw.length - 1]?.co ?? last.co, last.co) > spacing * 0.25) raw.push(last);

  const stabilizer = clamp(brush.stabilizer, 0, 0.95);
  let smoothed = raw[0]?.co ?? last.co;
  return raw.map((sample, i) => {
    smoothed = lerp3(smoothed, sample.co, 1 - stabilizer);
    const jitterAmount = brush.jitter * brush.radius;
    const co: Vec3 = [
      smoothed[0] + (seeded(brush.seed, i, 1) - 0.5) * 2 * jitterAmount,
      smoothed[1] + (seeded(brush.seed, i, 2) - 0.5) * 2 * jitterAmount,
      smoothed[2] + (seeded(brush.seed, i, 3) - 0.5) * 2 * jitterAmount,
    ];
    const pressure = clamp(sample.pressure ?? 1, 0, 1) ** Math.max(0.05, brush.pressureCurve);
    return {
      co,
      radius: Math.max(0.0005, brush.radius * pressure * clamp(brush.aspect, 0.05, 4)),
      opacity: clamp(brush.strength * (0.35 + 0.65 * pressure), 0, 1),
      rotation: brush.angle,
      uv: [raw.length > 1 ? i / (raw.length - 1) : 0, 0] as Vec2,
      pressure,
    };
  });
}

function pointInPolygon(point: Vec3, polygon: Vec3[]): boolean {
  // Project onto the polygon's dominant plane (drop smallest extent).
  const extents = [0, 1, 2].map((axis) => {
    const values = polygon.map((p) => p[axis] as number);
    return Math.max(...values) - Math.min(...values);
  });
  const drop = extents.indexOf(Math.min(...extents));
  const axes = [0, 1, 2].filter((axis) => axis !== drop);
  const x = point[axes[0] as number] as number;
  const y = point[axes[1] as number] as number;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]?.[axes[0] as number] as number;
    const yi = polygon[i]?.[axes[1] as number] as number;
    const xj = polygon[j]?.[axes[0] as number] as number;
    const yj = polygon[j]?.[axes[1] as number] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface FillOptions {
  /** Max endpoint gap treated as closed (leakage tolerance). */
  threshold: number;
  extend: number;
  /** Dilate (+) / erode (−) the region about its centroid. */
  dilate: number;
  invert: boolean;
  unoccluded: boolean;
  transparentAreas: boolean;
  leakageFix: boolean;
}

export const defaultFillOptions = (): FillOptions => ({
  threshold: 0.25,
  extend: 0,
  dilate: 0,
  invert: false,
  unoccluded: false,
  transparentAreas: false,
  leakageFix: true,
});

export interface FillResult {
  stroke: GreasePencilStroke | null;
  leakage: boolean;
  message: string;
}

/** Fill flood: finds the smallest stroke-enclosed region containing
 * the seed point and emits it as a fill stroke. Open strokes whose
 * endpoint gap is within threshold close virtually; a seed in no
 * enclosed region is leakage (reported, nothing created unless
 * leakageFix synthesises a boundary circle of radius extend). */
export function fillRegion(
  strokes: GreasePencilStroke[],
  seed: Vec3,
  materialId: string,
  options: FillOptions,
): FillResult {
  const candidates = strokes
    .filter((s) => !s.fill && s.points.length >= 3)
    .map((s) => {
      const points = s.points.map((p) => p.co);
      const gap = dist(points[0] as Vec3, points[points.length - 1] as Vec3);
      return { stroke: s, points, closed: s.cyclic || gap <= options.threshold };
    })
    .filter((c) => c.closed && pointInPolygon(seed, c.points) !== options.invert)
    .sort((a, b) => polygonArea(a.points) - polygonArea(b.points));
  const chosen = options.unoccluded ? candidates[candidates.length - 1] : candidates[0];
  if (!chosen) {
    if (options.leakageFix && options.extend > 0) {
      const circle: Vec3[] = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return [
          seed[0] + Math.cos(a) * options.extend,
          seed[1] + Math.sin(a) * options.extend,
          seed[2],
        ];
      });
      return {
        stroke: { ...strokeFromPoints(circle, materialId, { cyclic: true, fill: true }) },
        leakage: true,
        message: 'Leakage: no enclosed region; boundary synthesised from extend radius',
      };
    }
    return { stroke: null, leakage: true, message: 'Leakage: seed is not inside a closed stroke' };
  }
  const centroid = chosen.points
    .reduce<Vec3>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0])
    .map((v) => v / chosen.points.length) as Vec3;
  const scale = 1 + options.dilate + options.extend * 0.1;
  const points = chosen.points.map((p) => lerp3(centroid, p, scale));
  const stroke = strokeFromPoints(points, materialId, { cyclic: true, fill: true });
  if (options.transparentAreas)
    stroke.points.forEach((p) => {
      p.opacity = 0.5;
    });
  return { stroke, leakage: false, message: 'Filled enclosed region' };
}

function polygonArea(points: Vec3[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Vec3;
    const b = points[(i + 1) % points.length] as Vec3;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area / 2);
}

/** Eraser: point removes points in radius (splitting strokes),
 * stroke removes whole strokes touched, soft fades opacity. */
function eraseStrokes(
  strokes: GreasePencilStroke[],
  centre: Vec3,
  brush: GreasePencilBrush,
): GreasePencilStroke[] {
  if (brush.kind === 'eraserStroke')
    return strokes.filter((s) => !s.points.some((p) => dist(p.co, centre) <= brush.radius));
  if (brush.kind === 'eraserSoft') {
    for (const stroke of strokes)
      for (const point of stroke.points) {
        const d = dist(point.co, centre);
        if (d < brush.radius)
          point.opacity = clamp(point.opacity - brush.strength * (1 - d / brush.radius), 0, 1);
      }
    return strokes.filter((s) => s.points.some((p) => p.opacity > 0.01));
  }
  const result: GreasePencilStroke[] = [];
  for (const stroke of strokes) {
    let run: GreasePencilPoint[] = [];
    const flush = () => {
      if (run.length >= 2) result.push({ ...stroke, id: nextId('gp-stroke'), points: run });
      run = [];
    };
    for (const point of stroke.points) {
      if (dist(point.co, centre) <= brush.radius) flush();
      else run.push(point);
    }
    flush();
  }
  return result;
}

/** Adaptive simplify (Douglas–Peucker in 3D). */
export function simplifyStroke(stroke: GreasePencilStroke, tolerance: number): GreasePencilStroke {
  const points = stroke.points;
  if (points.length <= 2) return stroke;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const recurse = (start: number, end: number) => {
    const a = points[start]?.co as Vec3;
    const b = points[end]?.co as Vec3;
    let maxDistance = 0;
    let index = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i]?.co as Vec3;
      const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const length = Math.hypot(...ab) || 1;
      const cross: Vec3 = [
        (p[1] - a[1]) * ab[2] - (p[2] - a[2]) * ab[1],
        (p[2] - a[2]) * ab[0] - (p[0] - a[0]) * ab[2],
        (p[0] - a[0]) * ab[1] - (p[1] - a[1]) * ab[0],
      ];
      const d = Math.hypot(...cross) / length;
      if (d > maxDistance) {
        maxDistance = d;
        index = i;
      }
    }
    if (index > 0 && maxDistance > tolerance) {
      keep[index] = true;
      recurse(start, index);
      recurse(index, end);
    }
  };
  recurse(0, points.length - 1);
  return { ...stroke, points: points.filter((_, i) => keep[i]) };
}

/** Arc-length resample to `count` points (interpolation pairing). */
export function resampleStroke(stroke: GreasePencilStroke, count: number): GreasePencilPoint[] {
  const points = stroke.points;
  if (points.length === 0 || count <= 0) return [];
  if (points.length === 1)
    return Array.from({ length: count }, () => structuredClone(points[0] as GreasePencilPoint));
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(
      (lengths[i - 1] as number) + dist(points[i - 1]?.co as Vec3, points[i]?.co as Vec3),
    );
  if (stroke.cyclic)
    lengths.push(
      (lengths[lengths.length - 1] as number) +
        dist(points[points.length - 1]?.co as Vec3, points[0]?.co as Vec3),
    );
  const total = lengths[lengths.length - 1] as number;
  const result: GreasePencilPoint[] = [];
  for (let i = 0; i < count; i++) {
    const target = count === 1 ? 0 : (i / (count - 1)) * total;
    let segment = 1;
    while (segment < lengths.length - 1 && (lengths[segment] as number) < target) segment++;
    const a = points[(segment - 1) % points.length] as GreasePencilPoint;
    const b = points[segment % points.length] as GreasePencilPoint;
    const span = (lengths[segment] as number) - (lengths[segment - 1] as number) || 1;
    const t = clamp((target - (lengths[segment - 1] as number)) / span, 0, 1);
    result.push({
      co: lerp3(a.co, b.co, t),
      radius: lerp(a.radius, b.radius, t),
      opacity: lerp(a.opacity, b.opacity, t),
      rotation: lerp(a.rotation, b.rotation, t),
      uv: [lerp(a.uv[0], b.uv[0], t), lerp(a.uv[1], b.uv[1], t)],
      pressure: lerp(a.pressure, b.pressure, t),
    });
  }
  return result;
}

export function interpolateStrokes(
  from: GreasePencilStroke[],
  to: GreasePencilStroke[],
  t: number,
): GreasePencilStroke[] {
  const result: GreasePencilStroke[] = [];
  const paired = Math.min(from.length, to.length);
  for (let i = 0; i < paired; i++) {
    const a = from[i] as GreasePencilStroke;
    const b = to[i] as GreasePencilStroke;
    const count = Math.max(a.points.length, b.points.length, 2);
    const pa = resampleStroke(a, count);
    const pb = resampleStroke(b, count);
    result.push({
      ...structuredClone(t < 0.5 ? a : b),
      points: pa.map((point, j) => {
        const other = pb[j] as GreasePencilPoint;
        return {
          co: lerp3(point.co, other.co, t),
          radius: lerp(point.radius, other.radius, t),
          opacity: lerp(point.opacity, other.opacity, t),
          rotation: lerp(point.rotation, other.rotation, t),
          uv: [lerp(point.uv[0], other.uv[0], t), lerp(point.uv[1], other.uv[1], t)] as Vec2,
          pressure: lerp(point.pressure, other.pressure, t),
        };
      }),
    });
  }
  for (let i = paired; i < from.length; i++) {
    const fading = structuredClone(from[i] as GreasePencilStroke);
    fading.points.forEach((p) => {
      p.opacity *= 1 - t;
    });
    result.push(fading);
  }
  for (let i = paired; i < to.length; i++) {
    const fading = structuredClone(to[i] as GreasePencilStroke);
    fading.points.forEach((p) => {
      p.opacity *= t;
    });
    result.push(fading);
  }
  return result;
}

export interface EvaluatedGreaseStroke {
  stroke: GreasePencilStroke;
  layerId: string;
  color: Vec3;
  opacity: number;
  blendMode: GreasePencilLayer['blendMode'];
  ghost?: 'before' | 'after' | undefined;
  holdout: boolean;
}

export interface GreasePencilEvaluation {
  frame: number;
  layers: {
    layerId: string;
    name: string;
    opacity: number;
    blendMode: string;
    strokes: BlenderGreasePencilStroke[];
  }[];
  ghosts: {
    frame: number;
    side: 'before' | 'after';
    opacity: number;
    color: [number, number, number];
    strokes: BlenderGreasePencilStroke[];
  }[];
  effects: { id: string; type: BlenderGreasePencilEffectType; params: number[] }[];
  strokeCount: number;
  pointCount: number;
  warnings: string[];
}

export function evaluateGreasePencil(
  document: BlenderSceneDocument,
  frame: number,
  greasePencilId?: string,
): GreasePencilEvaluation {
  const gp = activeGp(document, greasePencilId);
  const timeOffset = gp.modifiers
    .filter((modifier) => modifier.type === 'timeOffset' && !modifier.mute)
    .reduce((sum, modifier) => sum + finite(modifier.params[0], 0), 0);
  const effectiveFrame = Math.round(frame + timeOffset);
  const warnings: string[] = [];
  const layers = gp.layers
    .filter((layer) => !layer.hide && layer.useInViewLayer)
    .map((layer) => {
      const held = keyframeAt(layer, effectiveFrame);
      let strokes = held ? clone(held.strokes) : [];
      if (gp.drawSettings.interpolate && held) {
        const next = layer.keyframes.find((keyframe) => keyframe.frame > effectiveFrame);
        if (next && next.frame > held.frame) {
          strokes = interpolateStrokes(
            held.strokes,
            next.strokes,
            (effectiveFrame - held.frame) / (next.frame - held.frame),
          );
        }
      }
      for (const modifier of gp.modifiers) {
        if (modifier.mute || (modifier.layerId && modifier.layerId !== layer.id)) continue;
        strokes = applyModifier(strokes, modifier, effectiveFrame, document, gp);
      }
      return {
        layerId: layer.id,
        name: layer.name,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        strokes,
      };
    });
  const ghosts: GreasePencilEvaluation['ghosts'] = [];
  if (gp.onionSkinning.enabled) {
    for (const layer of gp.layers) {
      if (!layer.onionSkinning || layer.hide) continue;
      const before = layer.keyframes
        .filter((key) => key.frame < effectiveFrame)
        .slice(-gp.onionSkinning.before);
      const after = layer.keyframes
        .filter((key) => key.frame > effectiveFrame)
        .slice(0, gp.onionSkinning.after);
      for (const key of before) {
        if (!gp.onionSkinning.ghostTypes.includes(key.type)) continue;
        ghosts.push({
          frame: key.frame,
          side: 'before',
          opacity: gp.onionSkinning.opacity,
          color: gp.onionSkinning.beforeColor,
          strokes: clone(key.strokes),
        });
      }
      for (const key of after) {
        if (!gp.onionSkinning.ghostTypes.includes(key.type)) continue;
        ghosts.push({
          frame: key.frame,
          side: 'after',
          opacity: gp.onionSkinning.opacity,
          color: gp.onionSkinning.afterColor,
          strokes: clone(key.strokes),
  strokes: EvaluatedGreaseStroke[];
  ghosts: EvaluatedGreaseStroke[];
  warnings: string[];
}

function layerStrokesAt(layer: GreasePencilLayer, frame: number): GreasePencilStroke[] {
  const before = [...layer.frames].reverse().find((f) => f.frame <= frame);
  const after = layer.frames.find((f) => f.frame > frame);
  if (!before) return structuredClone(after?.strokes ?? []);
  if (!after || before.frame === frame) return structuredClone(before.strokes);
  return interpolateStrokes(
    before.strokes,
    after.strokes,
    (frame - before.frame) / (after.frame - before.frame),
  );
}

export function onionGhostFrames(
  layer: GreasePencilLayer,
  frame: number,
  onion: BlenderGreasePencil['onion'],
): Array<{ key: GreasePencilFrame; side: 'before' | 'after'; distance: number }> {
  if (!onion.use || !layer.onionSkin) return [];
  const eligible = layer.frames.filter(
    (f) => f.frame !== frame && onion.ghostTypes.includes(f.type),
  );
  const before = eligible
    .filter((f) => f.frame < frame)
    .sort((a, b) => b.frame - a.frame)
    .slice(0, Math.max(0, onion.before))
    .map((key, i) => ({ key, side: 'before' as const, distance: i + 1 }));
  const after = eligible
    .filter((f) => f.frame > frame)
    .sort((a, b) => a.frame - b.frame)
    .slice(0, Math.max(0, onion.after))
    .map((key, i) => ({ key, side: 'after' as const, distance: i + 1 }));
  return [...before, ...after];
}

export function evaluateGreasePencil(
  data: BlenderGreasePencil,
  frame: number,
): GreasePencilEvaluation {
  const warnings: string[] = [];
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const strokes: EvaluatedGreaseStroke[] = [];
  const ghosts: EvaluatedGreaseStroke[] = [];
  const maskPolygons = (layer: GreasePencilLayer): Vec3[][] =>
    layer.maskLayerIds.flatMap((id) => {
      const mask = data.layers.find((l) => l.id === id);
      if (!mask) {
        warnings.push(`Mask layer ${id} not found`);
        return [];
      }
      return layerStrokesAt(mask, frame)
        .filter((s) => s.points.length >= 3)
        .map((s) => s.points.map((p) => p.co));
    });
  for (const layer of data.layers) {
    if (layer.hide || !layer.useInViewLayer) continue;
    const masks = maskPolygons(layer);
    for (const stroke of layerStrokesAt(layer, frame)) {
      const material = materials.get(stroke.materialId);
      const part = stroke.fill ? material?.fill : material?.stroke;
      if (material && part && !part.show) continue;
      if (masks.length > 0) {
        const centroid = stroke.points[0]?.co ?? [0, 0, 0];
        const inside = masks.some((polygon) => pointInPolygon(centroid as Vec3, polygon));
        if (inside === layer.invertMask) continue;
      }
      strokes.push({
        stroke,
        layerId: layer.id,
        color: part?.color ?? [0, 0, 0],
        opacity: clamp(layer.opacity * (part?.alpha ?? 1), 0, 1),
        blendMode: layer.blendMode,
        holdout: material?.holdout ?? false,
      });
    }
    for (const ghost of onionGhostFrames(layer, frame, data.onion)) {
      for (const stroke of ghost.key.strokes) {
        ghosts.push({
          stroke: structuredClone(stroke),
          layerId: layer.id,
          color: ghost.side === 'before' ? data.onion.colorBefore : data.onion.colorAfter,
          opacity: clamp(data.onion.opacity / ghost.distance, 0, 1),
          blendMode: 'regular',
          ghost: ghost.side,
          holdout: false,
        });
      }
    }
  }
  let evaluatedLayers = layers;
  const effects = gp.effects
    .filter((effect) => !effect.mute)
    .map((effect) => ({ id: effect.id, type: effect.type, params: effect.params }));
  if (effects.some((effect) => effect.type === 'flip')) {
    evaluatedLayers = layers.map((layer) => ({
      ...layer,
      strokes: mapPoints(layer.strokes, (entry) => {
        entry.position = [-entry.position[0], entry.position[1], entry.position[2]];
      }),
    }));
  }
  const strokeCount = evaluatedLayers.reduce((sum, layer) => sum + layer.strokes.length, 0);
  const pointCount = evaluatedLayers.reduce(
    (sum, layer) => sum + layer.strokes.reduce((inner, stroke) => inner + stroke.points.length, 0),
    0,
  );
  if (strokeCount === 0) warnings.push('No strokes evaluate at this frame');
  return {
    frame: effectiveFrame,
    layers: evaluatedLayers,
    ghosts,
    effects,
    strokeCount,
    pointCount,
    warnings,
  };
}

/** Pressure response for a brush curve. */
export function pressureFactor(
  curve: GreasePencilBrushSettings['pressureCurve'],
  pressure: number,
): number {
  const value = clamp(pressure, 0, 1);
  if (curve === 'soft') return Math.sqrt(value);
  if (curve === 'hard') return value * value;
  return value;
}

/** Capture a drawn stroke: stabilizer smoothing, seeded jitter,
 * pressure radius/opacity, placement offset, auto-merge. */
export function captureStroke(
  positions: Vec3[],
  pressures: number[],
  brushName: GreasePencilBrush,
  settings: Partial<GreasePencilBrushSettings>,
  materialId: string,
  options: { offset?: Vec3; autoMerge?: boolean; seed?: number } = {},
): BlenderGreasePencilStroke {
  const brush = { ...GREASE_PENCIL_BRUSHES[brushName], ...settings };
  const offset = options.offset ?? [0, 0, 0];
  const smoothed: Vec3[] = [];
  positions.forEach((position, index) => {
    const previous = smoothed[index - 1];
    if (!previous || brush.stabilizer <= 0) {
      smoothed.push([...position]);
    } else {
      const factor = clamp(brush.stabilizer, 0, 0.95);
      smoothed.push(
        position.map(
          (value, axis) => (previous[axis] as number) * factor + value * (1 - factor),
        ) as Vec3,
      );
    }
  });
  const stroke = strokeFrom(materialId, smoothed, { fill: brushName === 'fill' });
  stroke.cyclic = brushName === 'fill';
  stroke.points = smoothed.map((position, index) => {
    const pressure = pressureFactor(brush.pressureCurve, pressures[index] ?? 1);
    const entry = point(
      [
        position[0] + offset[0] + noise(options.seed ?? 1, index) * brush.jitter,
        position[1] + offset[1] + noise((options.seed ?? 1) + 7, index) * brush.jitter,
        position[2] + offset[2],
      ],
      Math.max(0.0001, brush.radius * (0.25 + 0.75 * pressure) * brush.aspect),
      clamp(brush.strength * (0.3 + 0.7 * pressure), 0, 1),
    );
    entry.rotation = brush.angle;
    entry.uv = [smoothed.length > 1 ? index / (smoothed.length - 1) : 0, 0];
    return entry;
  });
  if (options.autoMerge && stroke.points.length > 2) {
    const first = stroke.points[0] as BlenderGreasePencilPoint;
    const last = stroke.points[stroke.points.length - 1] as BlenderGreasePencilPoint;
    const distance = Math.hypot(
      first.position[0] - last.position[0],
      first.position[1] - last.position[1],
    );
    if (distance < brush.radius * 4) stroke.cyclic = true;
  }
  return stroke;
}

function distanceToSegment(pointValue: Vec3, a: Vec3, b: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const lengthSq = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t =
    lengthSq === 0
      ? 0
      : clamp(
          ((pointValue[0] - a[0]) * ab[0] +
            (pointValue[1] - a[1]) * ab[1] +
            (pointValue[2] - a[2]) * ab[2]) /
            lengthSq,
          0,
          1,
        );
  return Math.hypot(
    pointValue[0] - (a[0] + ab[0] * t),
    pointValue[1] - (a[1] + ab[1] * t),
    pointValue[2] - (a[2] + ab[2] * t),
  );
}

export type GreasePencilOperator =
  | 'addObject'
  | 'deleteObject'
  | 'renameObject'
  | 'addLayer'
  | 'updateLayer'
  | 'moveLayer'
  | 'deleteLayer'
  | 'setActiveLayer'
  | 'addMaterial'
  | 'updateMaterial'
  | 'setActiveMaterial'
  | 'drawStroke'
  | 'erase'
  | 'sculptStroke'
  | 'vertexPaint'
  | 'weightPaint'
  | 'insertKeyframe'
  | 'deleteKeyframe'
  | 'duplicateKeyframe'
  | 'addModifier'
  | 'updateModifier'
  | 'moveModifier'
  | 'deleteModifier'
  | 'addEffect'
  | 'updateEffect'
  | 'deleteEffect'
  | 'updateSettings'
  | 'convertToCurve'
  | 'convertToMesh'
  | 'importSvg'
  | 'exportSvg'
  | 'selectStrokes';

export interface GreasePencilOperatorOptions {
  greasePencilId?: string;
  layerId?: string;
  materialId?: string;
  modifierId?: string;
  effectId?: string;
  name?: string;
  preset?: BlenderGreasePencilPreset;
  frame?: number;
  amount?: number;
  brush?: GreasePencilBrush;
  sculptBrush?: GreasePencilSculptBrush;
  positions?: Vec3[];
  pressures?: number[];
  position?: Vec3;
  radius?: number;
  strength?: number;
  color?: [number, number, number, number];
  blank?: boolean;
  keyframeType?: BlenderGreasePencilKeyframe['type'];
  modifierType?: BlenderGreasePencilModifierType;
  effectType?: BlenderGreasePencilEffectType;
  params?: number[];
  svg?: string;
  layer?: Partial<BlenderGreasePencilLayer>;
  material?: Partial<BlenderGreasePencilMaterial>;
  settings?: Partial<BlenderGreasePencil['drawSettings']>;
  onionSkinning?: Partial<BlenderGreasePencil['onionSkinning']>;
  brushSettings?: Partial<GreasePencilBrushSettings>;
}

export interface GreasePencilOperatorResult {
  message: string;
  evaluation?: GreasePencilEvaluation;
  svg?: string;
  converted?: { vertices: Vec3[]; edges: [number, number][]; faces: number[][] };
}

function editableKeyframe(
  layer: BlenderGreasePencilLayer,
  frame: number,
): BlenderGreasePencilKeyframe {
  if (layer.lock) throw new Error(`Layer ${layer.name} is locked`);
  let keyframe = layer.keyframes.find((entry) => entry.frame === frame);
  if (!keyframe) {
    const held = keyframeAt(layer, frame);
    keyframe = {
      frame,
      type: 'keyframe',
      blank: false,
      selected: true,
      strokes: held ? clone(held.strokes) : [],
    };
    layer.keyframes.push(keyframe);
    layer.keyframes.sort((a, b) => a.frame - b.frame);
  }
  keyframe.blank = false;
  return keyframe;
}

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

/** Parse SVG path/polyline/polygon geometry into strokes (M/L/Z + points). */
export function svgToStrokes(svg: string, materialId: string): BlenderGreasePencilStroke[] {
  const strokes: BlenderGreasePencilStroke[] = [];
  for (const match of svg.matchAll(/<path[^>]*\bd="([^"]+)"/g)) {
    const tokens = (match[1] ?? '').match(/[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    const positions: Vec3[] = [];
    let cyclic = false;
    let index = 0;
    while (index < tokens.length) {
      const token = tokens[index] as string;
      if (/[Zz]/.test(token)) {
        cyclic = true;
        index += 1;
      } else if (/[MLml]/.test(token)) {
        index += 1;
      } else {
        const x = Number(token);
        const y = Number(tokens[index + 1] ?? 0);
        if (Number.isFinite(x) && Number.isFinite(y)) positions.push([x, -y, 0]);
        index += 2;
      }
    }
    if (positions.length > 1) strokes.push(strokeFrom(materialId, positions, { cyclic }));
  }
  for (const match of svg.matchAll(/<(?:polyline|polygon)[^>]*\bpoints="([^"]+)"/g)) {
    const numbers = (match[1] ?? '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g)?.map(Number) ?? [];
    const positions: Vec3[] = [];
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      positions.push([numbers[index] as number, -(numbers[index + 1] as number), 0]);
    }
    if (positions.length > 1) {
      strokes.push(strokeFrom(materialId, positions, { cyclic: match[0].startsWith('<polygon') }));
    }
  }
  return strokes;
  strokes.sort((a, b) => a.stroke.depthOrder - b.stroke.depthOrder);
  return { frame, strokes, ghosts, warnings };
}

/** Ribbon triangle mesh for viewport echo + glTF fallback. Stroke
 * width = point radius; round caps add a fan vertex; dots/dashes
 * skip segments; fill strokes fan-triangulate. Vertex colours ride
 * in sculpt.colors. */
export function greasePencilMesh(
  data: BlenderGreasePencil,
  frame: number,
  includeGhosts = false,
): BlenderMesh {
  const evaluation = evaluateGreasePencil(data, frame);
  const all = includeGhosts ? [...evaluation.ghosts, ...evaluation.strokes] : evaluation.strokes;
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const colors: Vec3[] = [];
  const push = (co: Vec3, color: Vec3, opacity: number) => {
    vertices.push(co);
    colors.push([
      lerp(1, color[0], opacity),
      lerp(1, color[1], opacity),
      lerp(1, color[2], opacity),
    ]);
    return vertices.length - 1;
  };
  for (const evaluated of all) {
    const { stroke } = evaluated;
    const material = materials.get(stroke.materialId);
    if (stroke.fill) {
      if (stroke.points.length < 3) continue;
      const centroid = stroke.points
        .reduce<Vec3>((acc, p) => [acc[0] + p.co[0], acc[1] + p.co[1], acc[2] + p.co[2]], [0, 0, 0])
        .map((v) => v / stroke.points.length) as Vec3;
      const centre = push(centroid, evaluated.color, evaluated.opacity);
      const ring = stroke.points.map((p) =>
        push(p.co, evaluated.color, evaluated.opacity * p.opacity),
      );
      ring.forEach((vertex, i) => {
        faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
      });
      continue;
    }
    const style = material?.stroke.style ?? 'solid';
    const pairs: Array<[number, number]> = [];
    stroke.points.forEach((point, i) => {
      const next = stroke.points[Math.min(i + 1, stroke.points.length - 1)] as GreasePencilPoint;
      const prev = stroke.points[Math.max(i - 1, 0)] as GreasePencilPoint;
      const tangent: Vec3 = [
        next.co[0] - prev.co[0],
        next.co[1] - prev.co[1],
        next.co[2] - prev.co[2],
      ];
      let side: Vec3 = [-tangent[1], tangent[0], 0];
      const length = Math.hypot(...side);
      side = length > 1e-6 ? [side[0] / length, side[1] / length, 0] : [1, 0, 0];
      const r = point.radius;
      pairs.push([
        push(
          [point.co[0] + side[0] * r, point.co[1] + side[1] * r, point.co[2]],
          evaluated.color,
          evaluated.opacity * point.opacity,
        ),
        push(
          [point.co[0] - side[0] * r, point.co[1] - side[1] * r, point.co[2]],
          evaluated.color,
          evaluated.opacity * point.opacity,
        ),
      ]);
    });
    const segmentCount = stroke.cyclic ? pairs.length : pairs.length - 1;
    for (let i = 0; i < segmentCount; i++) {
      if (style === 'dots' && i % 3 !== 0) continue;
      if (style === 'dashes' && i % 4 >= 2) continue;
      const a = pairs[i] as [number, number];
      const b = pairs[(i + 1) % pairs.length] as [number, number];
      faces.push([a[0], a[1], b[1]], [a[0], b[1], b[0]]);
    }
    if (stroke.caps === 'round' && !stroke.cyclic && stroke.points.length > 0) {
      for (const end of [
        stroke.points[0] as GreasePencilPoint,
        stroke.points[stroke.points.length - 1] as GreasePencilPoint,
      ]) {
        const centre = push(end.co, evaluated.color, evaluated.opacity * end.opacity);
        const ring: number[] = [];
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          ring.push(
            push(
              [
                end.co[0] + Math.cos(angle) * end.radius,
                end.co[1] + Math.sin(angle) * end.radius,
                end.co[2],
              ],
              evaluated.color,
              evaluated.opacity * end.opacity,
            ),
          );
        }
        ring.forEach((vertex, i) => {
          faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
        });
      }
    }
  }
  return {
    vertices,
    faces,
    shadeSmooth: false,
    sculpt: { mask: vertices.map(() => 0), faceSets: faces.map(() => 0), colors },
  };
}

export function greasePencilStatistics(data: BlenderGreasePencil, frame: number) {
  const evaluation = evaluateGreasePencil(data, frame);
  return {
    layers: data.layers.length,
    materials: data.materials.length,
    keyframes: data.layers.reduce((sum, l) => sum + l.frames.length, 0),
    strokes: evaluation.strokes.length,
    points: evaluation.strokes.reduce((sum, s) => sum + s.stroke.points.length, 0),
    ghosts: evaluation.ghosts.length,
    warnings: evaluation.warnings,
  };
}

export type GreasePencilOperator =
  | 'add'
  | 'draw'
  | 'fill'
  | 'erase'
  | 'select'
  | 'transform'
  | 'extrude'
  | 'subdivide'
  | 'dissolve'
  | 'separate'
  | 'copy'
  | 'paste'
  | 'simplify'
  | 'setPoint'
  | 'setStroke'
  | 'layerAdd'
  | 'layerRemove'
  | 'layerMove'
  | 'layerUpdate'
  | 'materialAdd'
  | 'materialUpdate'
  | 'materialRemove'
  | 'keyframeInsert'
  | 'keyframeDelete'
  | 'keyframeBlank'
  | 'keyframeDuplicate'
  | 'keyframeBreakdown'
  | 'multiframeTransform'
  | 'convertToCurve'
  | 'convertToMesh'
  | 'convertFromObject'
  | 'updateSettings';

export interface GreasePencilOperatorOptions {
  objectId?: string | undefined;
  preset?: GreasePencilPreset | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  layerId?: string | undefined;
  materialId?: string | undefined;
  strokeIds?: string[] | undefined;
  samples?: DrawSample[] | undefined;
  brush?: Partial<GreasePencilBrush> | undefined;
  fill?: Partial<FillOptions> | undefined;
  seedPoint?: Vec3 | undefined;
  translation?: Vec3 | undefined;
  scale?: number | undefined;
  rotationZ?: number | undefined;
  amount?: number | undefined;
  direction?: 'up' | 'down' | undefined;
  layer?: Partial<GreasePencilLayer> | undefined;
  material?: Partial<GreasePencilMaterial> | undefined;
  point?: Partial<GreasePencilPoint> | undefined;
  stroke?: Partial<GreasePencilStroke> | undefined;
  targetFrame?: number | undefined;
  selectedFrames?: number[] | undefined;
  falloff?: number | undefined;
  settings?: Partial<BlenderGreasePencil['drawSettings']> | undefined;
  onion?: Partial<BlenderGreasePencil['onion']> | undefined;
  sourceObjectId?: string | undefined;
}

export interface GreasePencilOperatorResult {
  objectId: string;
  createdObjectId?: string | undefined;
  message: string;
  leakage?: boolean | undefined;
}

function findObject(document: BlenderSceneDocument, objectId?: string): BlenderObject {
  const object = objectId
    ? document.objects.find((o) => o.id === objectId)
    : greasePencilObjects(document)[0];
  if (object?.kind !== 'greasePencil') throw new Error('Grease pencil object not found');
  normalizeGreasePencil(object);
  return object;
}

function selectedStrokes(frame: GreasePencilFrame, ids?: string[]): GreasePencilStroke[] {
  if (ids && ids.length > 0) return frame.strokes.filter((s) => ids.includes(s.id));
  const selected = frame.strokes.filter((s) => s.select);
  return selected.length > 0 ? selected : frame.strokes;
}

function transformStroke(
  stroke: GreasePencilStroke,
  translation: Vec3,
  scale: number,
  rotationZ: number,
) {
  const cos = Math.cos(rotationZ);
  const sin = Math.sin(rotationZ);
  for (const point of stroke.points) {
    const x = point.co[0] * scale;
    const y = point.co[1] * scale;
    point.co = [
      x * cos - y * sin + translation[0],
      x * sin + y * cos + translation[1],
      point.co[2] * scale + translation[2],
    ];
    point.radius *= Math.abs(scale);
  }
}

export function applyGreasePencilOperator(
  document: BlenderSceneDocument,
  operator: GreasePencilOperator,
  options: GreasePencilOperatorOptions = {},
): GreasePencilOperatorResult {
  const list = normalizeGreasePencils(document);
  const frame = Math.round(finite(options.frame, 1));
  if (operator === 'addObject') {
    const gp = createGreasePencil(options.preset ?? 'blank', document, options.name);
    list.push(gp);
    return {
      message: `Added grease pencil ${gp.name}`,
      evaluation: evaluateGreasePencil(document, frame, gp.id),
    };
  }
  const gp = activeGp(document, options.greasePencilId);
  const layer = () => activeLayer(gp, options.layerId);
  switch (operator) {
    case 'deleteObject': {
      document.greasePencils = list.filter((entry) => entry.id !== gp.id);
      return { message: `Deleted grease pencil ${gp.name}` };
    }
    case 'renameObject':
      gp.name = String(options.name || gp.name).slice(0, 200);
      return { message: `Renamed grease pencil to ${gp.name}` };
    case 'addLayer': {
      const created: BlenderGreasePencilLayer = {
        id: uid('gp-layer'),
        name: options.name || `Layer ${gp.layers.length + 1}`,
  if (operator === 'add') {
    const preset = options.preset ?? 'blank';
    if (preset === 'lineArt')
      throw new Error('Scene line art is deferred to slice 37 (Line Art modifier)');
    const object: BlenderObject = {
      id: nextId('grease-pencil'),
      name: options.name ?? 'Grease Pencil',
      kind: 'greasePencil',
      greasePencil: defaultGreasePencil(preset),
      transform: identityTransform(),
      color: '#222222',
      visible: true,
    };
    document.objects.push(object);
    return {
      objectId: object.id,
      createdObjectId: object.id,
      message: `Added ${preset} grease pencil`,
    };
  }

  const object = findObject(document, options.objectId);
  const data = object.greasePencil as BlenderGreasePencil;
  const frame = options.frame ?? 1;
  const layer = activeLayer(data, options.layerId);
  const done = (message: string, extra: Partial<GreasePencilOperatorResult> = {}) => ({
    objectId: object.id,
    message,
    ...extra,
  });

  switch (operator) {
    case 'draw': {
      if (layer.lock) throw new Error('Layer is locked');
      const brush = {
        ...defaultGreasePencilBrush(options.brush?.kind ?? 'pencil'),
        ...options.brush,
      };
      const points = drawStrokePoints(options.samples ?? [], brush);
      if (points.length < 2) throw new Error('Draw needs at least two samples');
      const key = ensureFrame(layer, frame);
      const materialId = data.drawSettings.pinMaterial
        ? data.activeMaterialId
        : (options.materialId ?? data.activeMaterialId);
      const stroke: GreasePencilStroke = {
        id: nextId('gp-stroke'),
        materialId,
        cyclic: false,
        caps: data.drawSettings.addCaps ? 'round' : 'flat',
        fill: false,
        depthOrder: data.drawSettings.depthOrder,
        points,
      };
      // Auto-merge: snap endpoints onto nearby existing endpoints.
      if (data.drawSettings.autoMerge > 0) {
        for (const existing of key.strokes) {
          for (const end of [existing.points[0], existing.points[existing.points.length - 1]]) {
            if (!end) continue;
            const first = stroke.points[0] as GreasePencilPoint;
            const lastPoint = stroke.points[stroke.points.length - 1] as GreasePencilPoint;
            if (dist(first.co, end.co) <= data.drawSettings.autoMerge) first.co = [...end.co];
            if (dist(lastPoint.co, end.co) <= data.drawSettings.autoMerge)
              lastPoint.co = [...end.co];
          }
        }
      }
      key.strokes.push(stroke);
      return done(`Drew ${brush.kind} stroke (${points.length} points)`);
    }
    case 'fill': {
      if (layer.lock) throw new Error('Layer is locked');
      const key = ensureFrame(layer, frame);
      const seed = options.seedPoint ?? options.samples?.[0]?.co;
      if (!seed) throw new Error('Fill needs a seed point');
      const result = fillRegion(key.strokes, seed, options.materialId ?? data.activeMaterialId, {
        ...defaultFillOptions(),
        ...options.fill,
      });
      if (result.stroke) key.strokes.push(result.stroke);
      return done(result.message, { leakage: result.leakage });
    }
    case 'erase': {
      if (layer.lock) throw new Error('Layer is locked');
      const brush = {
        ...defaultGreasePencilBrush(options.brush?.kind ?? 'eraserPoint'),
        ...options.brush,
      };
      const key = ensureFrame(layer, frame);
      for (const sample of options.samples ?? [])
        key.strokes = eraseStrokes(key.strokes, sample.co, brush);
      return done(`Erased with ${brush.kind}`);
    }
    case 'select': {
      const key = frameAt(layer, frame);
      const ids = options.strokeIds ?? [];
      for (const stroke of key.strokes) {
        stroke.select = ids.length === 0 ? true : ids.includes(stroke.id);
        stroke.points.forEach((p) => {
          p.select = stroke.select;
        });
      }
      return done(`Selected ${key.strokes.filter((s) => s.select).length} strokes`);
    }
    case 'transform': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        transformStroke(
          stroke,
          options.translation ?? [0, 0, 0],
          options.scale ?? 1,
          options.rotationZ ?? 0,
        );
      return done('Transformed strokes');
    }
    case 'extrude': {
      const key = ensureFrame(layer, frame);
      const offset = options.translation ?? [0, 0, options.amount ?? 0.5];
      const copies = selectedStrokes(key, options.strokeIds).map((stroke) => {
        const copy = structuredClone(stroke);
        copy.id = nextId('gp-stroke');
        transformStroke(copy, offset, 1, 0);
        return copy;
      });
      key.strokes.push(...copies);
      return done(`Extruded ${copies.length} strokes`);
    }
    case 'subdivide': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds)) {
        const points: GreasePencilPoint[] = [];
        stroke.points.forEach((point, i) => {
          points.push(point);
          const next = stroke.points[i + 1];
          if (next)
            points.push({
              co: lerp3(point.co, next.co, 0.5),
              radius: lerp(point.radius, next.radius, 0.5),
              opacity: lerp(point.opacity, next.opacity, 0.5),
              rotation: lerp(point.rotation, next.rotation, 0.5),
              uv: [lerp(point.uv[0], next.uv[0], 0.5), lerp(point.uv[1], next.uv[1], 0.5)],
              pressure: lerp(point.pressure, next.pressure, 0.5),
            });
        });
        stroke.points = points;
      }
      return done('Subdivided strokes');
    }
    case 'dissolve': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        stroke.points = stroke.points.filter(
          (_, i) => i % 2 === 0 || i === stroke.points.length - 1,
        );
      return done('Dissolved alternate points');
    }
    case 'separate': {
      const key = ensureFrame(layer, frame);
      const moving = selectedStrokes(key, options.strokeIds);
      key.strokes = key.strokes.filter((s) => !moving.includes(s));
      const separated: BlenderObject = {
        id: nextId('grease-pencil'),
        name: `${object.name} separated`,
        kind: 'greasePencil',
        greasePencil: {
          ...structuredClone(data),
          layers: data.layers.map((l) => ({
            ...structuredClone(l),
            frames: [{ frame, type: 'keyframe' as const, strokes: structuredClone(moving) }],
          })),
        },
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(separated);
      return done(`Separated ${moving.length} strokes`, { createdObjectId: separated.id });
    }
    case 'copy': {
      const key = frameAt(layer, frame);
      data.clipboard = structuredClone(selectedStrokes(key, options.strokeIds));
      return done(`Copied ${data.clipboard.length} strokes`);
    }
    case 'paste': {
      const key = ensureFrame(layer, frame);
      const pasted = structuredClone(data.clipboard ?? []);
      pasted.forEach((stroke) => {
        stroke.id = nextId('gp-stroke');
        transformStroke(stroke, options.translation ?? [0.2, 0.2, 0], 1, 0);
      });
      key.strokes.push(...pasted);
      return done(`Pasted ${pasted.length} strokes`);
    }
    case 'simplify': {
      const key = ensureFrame(layer, frame);
      const tolerance = options.amount ?? 0.05;
      key.strokes = key.strokes.map((stroke) =>
        selectedStrokes(key, options.strokeIds).includes(stroke)
          ? simplifyStroke(stroke, tolerance)
          : stroke,
      );
      return done('Simplified strokes');
    }
    case 'setPoint': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        for (const point of stroke.points) Object.assign(point, options.point ?? {});
      return done('Updated points');
    }
    case 'setStroke': {
      const key = ensureFrame(layer, frame);
      for (const stroke of selectedStrokes(key, options.strokeIds))
        Object.assign(stroke, options.stroke ?? {});
      return done('Updated strokes');
    }
    case 'layerAdd': {
      const created: GreasePencilLayer = {
        id: nextId('gp-layer'),
        name: options.name ?? `Layer ${data.layers.length + 1}`,
        hide: false,
        lock: false,
        opacity: 1,
        blendMode: 'regular',
        maskLayerIds: [],
        invertMask: false,
        parentBone: '',
        useInViewLayer: true,
        onionSkinning: true,
        keyframes: [{ frame, type: 'keyframe', blank: true, selected: true, strokes: [] }],
      };
      gp.layers.push(created);
      gp.activeLayerId = created.id;
      return { message: `Added layer ${created.name}` };
    }
    case 'updateLayer':
      Object.assign(layer(), options.layer ?? {});
      return { message: `Updated layer ${layer().name}` };
    case 'moveLayer': {
      const index = gp.layers.findIndex((entry) => entry.id === layer().id);
      const target = clamp(index + Math.round(finite(options.amount, 1)), 0, gp.layers.length - 1);
      const [moved] = gp.layers.splice(index, 1);
      if (moved) gp.layers.splice(target, 0, moved);
      return { message: `Moved layer ${layer().name}` };
    }
    case 'deleteLayer': {
      const target = layer();
      gp.layers = gp.layers.filter((entry) => entry.id !== target.id);
      gp.activeLayerId = gp.layers[0]?.id;
      return { message: `Deleted layer ${target.name}` };
    }
    case 'setActiveLayer':
      gp.activeLayerId = layer().id;
      return { message: `Active layer ${layer().name}` };
    case 'addMaterial': {
      const material = defaultGreasePencilMaterial(
        options.name || `Material ${gp.materials.length + 1}`,
      );
      gp.materials.push(material);
      gp.activeMaterialId = material.id;
      return { message: `Added material ${material.name}` };
    }
    case 'updateMaterial': {
      const material = gp.materials.find(
        (entry) => entry.id === (options.materialId ?? gp.activeMaterialId),
      );
      if (!material) throw new Error('Material not found');
      Object.assign(material, options.material ?? {});
      return { message: `Updated material ${material.name}` };
    }
    case 'setActiveMaterial': {
      const material = gp.materials.find((entry) => entry.id === options.materialId);
      if (!material) throw new Error('Material not found');
      gp.activeMaterialId = material.id;
      return { message: `Active material ${material.name}` };
    }
    case 'drawStroke': {
      const positions = options.positions ?? [];
      if (positions.length === 0) throw new Error('drawStroke needs positions');
      const brush = options.brush ?? 'pencil';
      if (brush.startsWith('eraser')) {
        return applyGreasePencilOperator(document, 'erase', { ...options, position: positions[0] });
      }
      const keyframe = editableKeyframe(layer(), frame);
      const offset: Vec3 =
        gp.drawSettings.placement === 'cursor' ? (options.position ?? [0, 0, 0]) : [0, 0, 0];
      const stroke = captureStroke(
        positions,
        options.pressures ?? [],
        brush,
        {
          ...(options.radius !== undefined ? { radius: options.radius } : {}),
          ...(options.strength !== undefined ? { strength: options.strength } : {}),
          ...options.brushSettings,
        },
        gp.drawSettings.pinMaterial
          ? (gp.activeMaterialId ?? '')
          : (options.materialId ?? gp.activeMaterialId ?? ''),
        { offset, autoMerge: gp.drawSettings.autoMerge },
      );
      if (!gp.drawSettings.addCaps) {
        stroke.capStart = 'flat';
        stroke.capEnd = 'flat';
      }
      keyframe.strokes.push(stroke);
      return {
        message: `Drew ${brush} stroke (${stroke.points.length} points)`,
        evaluation: evaluateGreasePencil(document, frame, gp.id),
      };
    }
    case 'erase': {
      const keyframe = editableKeyframe(layer(), frame);
      const centre = options.position ?? [0, 0, 0];
      const radius = Math.max(0.001, finite(options.radius, 0.1));
      const brush = options.brush ?? 'eraserPoint';
      const before = keyframe.strokes.length;
      if (brush === 'eraserStroke') {
        keyframe.strokes = keyframe.strokes.filter(
          (stroke) =>
            !stroke.points.some((entry, index) => {
              const next = stroke.points[index + 1];
              return next
                ? distanceToSegment(centre, entry.position, next.position) <= radius
                : Math.hypot(entry.position[0] - centre[0], entry.position[1] - centre[1]) <=
                    radius;
            }),
        );
      } else if (brush === 'eraserSoft') {
        for (const stroke of keyframe.strokes) {
          for (const entry of stroke.points) {
            const distance = Math.hypot(
              entry.position[0] - centre[0],
              entry.position[1] - centre[1],
            );
            if (distance < radius) {
              entry.opacity = clamp(
                entry.opacity - finite(options.strength, 0.5) * (1 - distance / radius),
                0,
                1,
              );
            }
          }
        }
        keyframe.strokes = keyframe.strokes.filter((stroke) =>
          stroke.points.some((entry) => entry.opacity > 0.01),
        );
      } else {
        for (const stroke of keyframe.strokes) {
          stroke.points = stroke.points.filter(
            (entry) =>
              Math.hypot(
                entry.position[0] - centre[0],
                entry.position[1] - centre[1],
                entry.position[2] - centre[2],
              ) > radius,
          );
        }
        keyframe.strokes = keyframe.strokes.filter((stroke) => stroke.points.length > 1);
      }
      return { message: `Erased (${before} → ${keyframe.strokes.length} strokes)` };
    }
    case 'sculptStroke':
    case 'vertexPaint':
    case 'weightPaint': {
      const keyframe = editableKeyframe(layer(), frame);
      const centre = options.position ?? [0, 0, 0];
      const radius = Math.max(0.001, finite(options.radius, 0.5));
      const strength = finite(options.strength, 0.5);
      const sculpt = options.sculptBrush ?? 'smooth';
      const clones: BlenderGreasePencilStroke[] = [];
      for (const stroke of keyframe.strokes) {
        const original = clone(stroke);
        stroke.points.forEach((entry, index) => {
          const distance = Math.hypot(entry.position[0] - centre[0], entry.position[1] - centre[1]);
          if (distance > radius) return;
          const falloff = (1 - distance / radius) * strength;
          if (operator === 'vertexPaint') {
            const colour = options.color ?? [1, 0, 0, 1];
            entry.color = entry.color.map(
              (value, axis) => value + ((colour[axis] as number) - value) * clamp(falloff, 0, 1),
            ) as [number, number, number, number];
          } else if (operator === 'weightPaint') {
            entry.weight = clamp(entry.weight + falloff, 0, 1);
          } else if (sculpt === 'thickness') {
            entry.radius = clamp(entry.radius * (1 + falloff), 0.0001, 10);
          } else if (sculpt === 'strength') {
            entry.opacity = clamp(entry.opacity + falloff, 0, 1);
          } else if (sculpt === 'grab' || sculpt === 'push') {
            const direction = options.positions?.[0] ?? [0.1, 0, 0];
            entry.position = entry.position.map(
              (value, axis) => value + (direction[axis] as number) * falloff,
            ) as Vec3;
          } else if (sculpt === 'twist') {
            const angle = falloff;
            const dx = entry.position[0] - centre[0];
            const dy = entry.position[1] - centre[1];
            entry.position = [
              centre[0] + dx * Math.cos(angle) - dy * Math.sin(angle),
              centre[1] + dx * Math.sin(angle) + dy * Math.cos(angle),
              entry.position[2],
            ];
          } else if (sculpt === 'pinch') {
            entry.position = entry.position.map(
              (value, axis) => value + ((centre[axis] as number) - value) * clamp(falloff, 0, 1),
            ) as Vec3;
          } else if (sculpt === 'randomize') {
            entry.position = entry.position.map(
              (value, axis) => value + noise(axis + 3, index) * falloff * 0.1,
            ) as Vec3;
          } else if (sculpt === 'smooth') {
            const prev = original.points[Math.max(0, index - 1)] as BlenderGreasePencilPoint;
            const next = original.points[
              Math.min(original.points.length - 1, index + 1)
            ] as BlenderGreasePencilPoint;
            entry.position = entry.position.map(
              (value, axis) =>
                value +
                (((prev.position[axis] as number) + (next.position[axis] as number)) / 2 - value) *
                  clamp(falloff, 0, 1),
            ) as Vec3;
          }
        });
        if (operator === 'sculptStroke' && sculpt === 'clone') {
          const copy = clone(original);
          copy.id = uid('gp-stroke');
          for (const entry of copy.points) entry.position[0] += finite(options.amount, 0.5);
          clones.push(copy);
        }
      }
      keyframe.strokes.push(...clones);
      return {
        message: `${operator} applied`,
        evaluation: evaluateGreasePencil(document, frame, gp.id),
      };
    }
    case 'insertKeyframe': {
      const target = layer();
      if (target.lock) throw new Error(`Layer ${target.name} is locked`);
      const held = keyframeAt(target, frame);
      const keyframe: BlenderGreasePencilKeyframe = {
        frame,
        type: options.keyframeType ?? 'keyframe',
        blank: options.blank ?? false,
        selected: true,
        strokes: options.blank ? [] : held ? clone(held.strokes) : [],
      };
      target.keyframes = target.keyframes.filter((entry) => entry.frame !== frame);
      target.keyframes.push(keyframe);
      target.keyframes.sort((a, b) => a.frame - b.frame);
      return { message: `Inserted ${keyframe.blank ? 'blank ' : ''}keyframe at ${frame}` };
    }
    case 'deleteKeyframe': {
      const target = layer();
      target.keyframes = target.keyframes.filter((entry) => entry.frame !== frame);
      return { message: `Deleted keyframe at ${frame}` };
    }
    case 'duplicateKeyframe': {
      const target = layer();
      const source = keyframeAt(target, frame);
      if (!source) throw new Error('No keyframe to duplicate');
      const destination = Math.round(finite(options.amount, frame + 10));
      target.keyframes = target.keyframes.filter((entry) => entry.frame !== destination);
      target.keyframes.push({ ...clone(source), frame: destination });
      target.keyframes.sort((a, b) => a.frame - b.frame);
      return { message: `Duplicated keyframe ${source.frame} → ${destination}` };
    }
    case 'addModifier': {
      const type = options.modifierType ?? 'mirror';
      const modifier: BlenderGreasePencilModifier = {
        id: uid('gp-modifier'),
        type,
        name: options.name || type,
        mute: false,
        layerId: options.layerId ?? '',
        params: options.params ?? [],
      };
      gp.modifiers.push(modifier);
      return {
        message: `Added ${type} modifier`,
        evaluation: evaluateGreasePencil(document, frame, gp.id),
      };
    }
    case 'updateModifier': {
      const modifier = gp.modifiers.find((entry) => entry.id === options.modifierId);
      if (!modifier) throw new Error('Modifier not found');
      if (options.params) modifier.params = options.params;
      if (options.name) modifier.name = options.name;
      if (options.amount !== undefined) modifier.mute = options.amount > 0;
      return { message: `Updated modifier ${modifier.name}` };
    }
    case 'moveModifier': {
      const index = gp.modifiers.findIndex((entry) => entry.id === options.modifierId);
      if (index < 0) throw new Error('Modifier not found');
      const target = clamp(
        index + Math.round(finite(options.amount, 1)),
        0,
        gp.modifiers.length - 1,
      );
      const [moved] = gp.modifiers.splice(index, 1);
      if (moved) gp.modifiers.splice(target, 0, moved);
      return { message: 'Moved modifier' };
    }
    case 'deleteModifier':
      gp.modifiers = gp.modifiers.filter((entry) => entry.id !== options.modifierId);
      return { message: 'Deleted modifier' };
    case 'addEffect': {
      const type = options.effectType ?? 'blur';
      gp.effects.push({
        id: uid('gp-effect'),
        type,
        name: options.name || type,
        mute: false,
        params: options.params ?? [],
      });
      return {
        message: `Added ${type} effect`,
        evaluation: evaluateGreasePencil(document, frame, gp.id),
      };
    }
    case 'updateEffect': {
      const effect = gp.effects.find((entry) => entry.id === options.effectId);
      if (!effect) throw new Error('Effect not found');
      if (options.params) effect.params = options.params;
      if (options.amount !== undefined) effect.mute = options.amount > 0;
      return { message: `Updated effect ${effect.name}` };
    }
    case 'deleteEffect':
      gp.effects = gp.effects.filter((entry) => entry.id !== options.effectId);
      return { message: 'Deleted effect' };
    case 'updateSettings':
      Object.assign(gp.drawSettings, options.settings ?? {});
      Object.assign(gp.onionSkinning, options.onionSkinning ?? {});
      return { message: 'Updated grease pencil settings' };
    case 'selectStrokes': {
      const keyframe = editableKeyframe(layer(), frame);
      for (const stroke of keyframe.strokes) stroke.selected = (options.amount ?? 1) > 0;
      return { message: `${keyframe.strokes.length} strokes selection updated` };
    }
    case 'convertToCurve':
    case 'convertToMesh': {
      const evaluation = evaluateGreasePencil(document, frame, gp.id);
      const vertices: Vec3[] = [];
      const edges: [number, number][] = [];
      const faces: number[][] = [];
      for (const evaluatedLayer of evaluation.layers) {
        for (const stroke of evaluatedLayer.strokes) {
          const base = vertices.length;
          for (const entry of stroke.points) vertices.push([...entry.position]);
          for (let index = 0; index + 1 < stroke.points.length; index += 1) {
            edges.push([base + index, base + index + 1]);
          }
          if (stroke.cyclic && stroke.points.length > 2) {
            edges.push([base + stroke.points.length - 1, base]);
            if (operator === 'convertToMesh' && stroke.fill) {
              faces.push(stroke.points.map((_, index) => base + index));
            }
          }
        }
      }
      return {
        message: `Converted to ${operator === 'convertToMesh' ? 'mesh' : 'curve'} (${vertices.length} vertices)`,
        converted: { vertices, edges, faces },
        evaluation,
      };
    }
    case 'importSvg': {
      const strokes = svgToStrokes(options.svg ?? '', gp.activeMaterialId ?? '');
      if (strokes.length === 0) throw new Error('No SVG path geometry found');
      editableKeyframe(layer(), frame).strokes.push(...strokes);
      return { message: `Imported ${strokes.length} SVG strokes` };
    }
    case 'exportSvg':
      return { message: 'Exported SVG', svg: strokesToSvg(gp, frame, document) };
        parentObjectId: null,
        parentBone: '',
        useInViewLayer: true,
        lineChange: false,
        onionSkin: true,
        frames: [{ frame, type: 'keyframe', strokes: [] }],
      };
      data.layers.push(created);
      data.activeLayerId = created.id;
      return done(`Added layer ${created.name}`);
    }
    case 'layerRemove': {
      if (data.layers.length <= 1) throw new Error('Cannot remove the last layer');
      data.layers = data.layers.filter((l) => l.id !== layer.id);
      data.activeLayerId = data.layers[0]?.id ?? '';
      return done(`Removed layer ${layer.name}`);
    }
    case 'layerMove': {
      const index = data.layers.indexOf(layer);
      const target = options.direction === 'down' ? index + 1 : index - 1;
      if (target < 0 || target >= data.layers.length) return done('Layer already at edge');
      const [moved] = data.layers.splice(index, 1);
      if (moved) data.layers.splice(target, 0, moved);
      return done(`Moved layer ${layer.name} ${options.direction ?? 'up'}`);
    }
    case 'layerUpdate': {
      Object.assign(layer, options.layer ?? {});
      if (options.name) layer.name = options.name;
      data.activeLayerId = layer.id;
      return done(`Updated layer ${layer.name}`);
    }
    case 'materialAdd': {
      const material = defaultGreasePencilMaterial(
        options.name ?? `Material ${data.materials.length + 1}`,
      );
      data.materials.push(material);
      data.activeMaterialId = material.id;
      return done(`Added material ${material.name}`);
    }
    case 'materialUpdate': {
      const material = data.materials.find(
        (m) => m.id === (options.materialId ?? data.activeMaterialId),
      );
      if (!material) throw new Error('Material not found');
      if (options.material?.stroke) Object.assign(material.stroke, options.material.stroke);
      if (options.material?.fill) Object.assign(material.fill, options.material.fill);
      const { stroke: _s, fill: _f, ...rest } = options.material ?? {};
      Object.assign(material, rest);
      data.activeMaterialId = material.id;
      return done(`Updated material ${material.name}`);
    }
    case 'materialRemove': {
      if (data.materials.length <= 1) throw new Error('Cannot remove the last material');
      const id = options.materialId ?? data.activeMaterialId;
      data.materials = data.materials.filter((m) => m.id !== id);
      data.activeMaterialId = data.materials[0]?.id ?? '';
      return done('Removed material');
    }
    case 'keyframeInsert': {
      ensureFrame(layer, frame);
      return done(`Inserted keyframe at ${frame}`);
    }
    case 'keyframeBlank': {
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      layer.frames.push({ frame, type: 'keyframe', strokes: [] });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Blank keyframe at ${frame}`);
    }
    case 'keyframeDelete': {
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      if (layer.frames.length === 0) layer.frames.push({ frame: 1, type: 'keyframe', strokes: [] });
      return done(`Deleted keyframe at ${frame}`);
    }
    case 'keyframeDuplicate': {
      const source = frameAt(layer, frame);
      const target = options.targetFrame ?? frame + 10;
      layer.frames = layer.frames.filter((f) => f.frame !== target);
      layer.frames.push({
        frame: target,
        type: source.type,
        strokes: structuredClone(source.strokes),
      });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Duplicated keyframe ${frame} → ${target}`);
    }
    case 'keyframeBreakdown': {
      const before = [...layer.frames].reverse().find((f) => f.frame < frame);
      const after = layer.frames.find((f) => f.frame > frame);
      if (!before || !after) throw new Error('Breakdown needs keyframes on both sides');
      const t = (frame - before.frame) / (after.frame - before.frame);
      layer.frames = layer.frames.filter((f) => f.frame !== frame);
      layer.frames.push({
        frame,
        type: 'breakdown',
        strokes: interpolateStrokes(before.strokes, after.strokes, t),
      });
      layer.frames.sort((a, b) => a.frame - b.frame);
      return done(`Breakdown keyframe at ${frame}`);
    }
    case 'multiframeTransform': {
      const selected = options.selectedFrames ?? layer.frames.map((f) => f.frame);
      const falloff = clamp(options.falloff ?? 0, 0, 1);
      selected.forEach((keyFrame, i) => {
        const key = layer.frames.find((f) => f.frame === keyFrame);
        if (!key) return;
        const weight =
          1 -
          falloff *
            (selected.length > 1
              ? Math.abs(i - (selected.length - 1) / 2) / ((selected.length - 1) / 2)
              : 0);
        const translation = (options.translation ?? [0, 0, 0]).map((v) => v * weight) as Vec3;
        for (const stroke of key.strokes)
          transformStroke(
            stroke,
            translation,
            1 + ((options.scale ?? 1) - 1) * weight,
            (options.rotationZ ?? 0) * weight,
          );
      });
      return done(`Multiframe transform over ${selected.length} keys`);
    }
    case 'convertToCurve': {
      const key = frameAt(layer, frame);
      const curveObject: BlenderObject = {
        id: nextId('gp-curve'),
        name: `${object.name} curve`,
        kind: 'curve',
        curve: {
          splines: key.strokes.map((stroke) => ({
            id: nextId('spline'),
            type: 'poly' as const,
            cyclic: stroke.cyclic,
            order: 2,
            useEndpoint: true,
            points: stroke.points.map((point) => ({
              id: nextId('curve-point'),
              co: [...point.co] as Vec3,
              handleType: 'vector' as const,
              radius: point.radius,
              tilt: point.rotation,
              weight: 1,
            })),
          })),
          resolutionU: 12,
          bevelDepth: 0.02,
          bevelResolution: 2,
          extrudeDepth: 0,
          fillCaps: true,
          twistMethod: 'minimum',
        },
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(curveObject);
      return done('Converted strokes to curve', { createdObjectId: curveObject.id });
    }
    case 'convertToMesh': {
      const meshObject: BlenderObject = {
        id: nextId('gp-mesh'),
        name: `${object.name} mesh`,
        kind: 'mesh',
        mesh: greasePencilMesh(data, frame),
        transform: structuredClone(object.transform),
        color: object.color,
        visible: true,
      };
      document.objects.push(meshObject);
      return done('Converted strokes to mesh ribbons', { createdObjectId: meshObject.id });
    }
    case 'convertFromObject': {
      const source = document.objects.find((o) => o.id === options.sourceObjectId);
      if (!source) throw new Error('Source object not found');
      const key = ensureFrame(layer, frame);
      const materialId = data.activeMaterialId;
      if (source.kind === 'curve' && source.curve) {
        for (const spline of source.curve.splines)
          key.strokes.push(
            strokeFromPoints(
              spline.points.map((p) => [...p.co] as Vec3),
              materialId,
              {
                cyclic: spline.cyclic,
              },
            ),
          );
      } else if (source.mesh) {
        const seen = new Set<string>();
        for (const face of source.mesh.faces)
          for (let i = 0; i < face.length; i++) {
            const a = face[i] as number;
            const b = face[(i + 1) % face.length] as number;
            const edgeKey = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(edgeKey)) continue;
            seen.add(edgeKey);
            key.strokes.push(
              strokeFromPoints(
                [
                  [...(source.mesh.vertices[a] as Vec3)] as Vec3,
                  [...(source.mesh.vertices[b] as Vec3)] as Vec3,
                ],
                materialId,
                { radius: 0.02 },
              ),
            );
          }
      } else {
        throw new Error('Source must be a curve or mesh object');
      }
      return done(`Converted ${source.name} to grease pencil strokes`);
    }
    case 'updateSettings': {
      Object.assign(data.drawSettings, options.settings ?? {});
      Object.assign(data.onion, options.onion ?? {});
      return done('Updated draw/onion settings');
    }
    default:
      throw new Error(`Unknown grease pencil operator ${operator}`);
  }
}
