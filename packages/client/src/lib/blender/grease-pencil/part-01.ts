/** Part 1 of 3 — split from ../grease-pencil.ts; entry re-exports all parts. */
import type {
  BlenderGreasePencil,
  BlenderGreasePencilKeyframe,
  BlenderGreasePencilLayer,
  BlenderGreasePencilMaterial,
  BlenderGreasePencilPoint,
  BlenderGreasePencilPreset,
  BlenderGreasePencilStroke,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';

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

export let counter = 0;
export const uid = (prefix: string) => {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
};
export const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
export const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
export const clone = <T>(value: T): T => structuredClone(value);
/** Deterministic hash noise in [-1, 1]. */
export const noise = (seed: number, index: number) => {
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
    holdout: false,
    selfOverlap: true,
  };
}

export function point(position: Vec3, radius = 0.02, opacity = 1): BlenderGreasePencilPoint {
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

export function strokeFrom(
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

export function circlePositions(center: Vec3, radius: number, segments = 24): Vec3[] {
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

export function normalizePoint(raw: Partial<BlenderGreasePencilPoint>): BlenderGreasePencilPoint {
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

export function activeGp(document: BlenderSceneDocument, id?: string): BlenderGreasePencil {
  const list = normalizeGreasePencils(document);
  const gp = list.find((entry) => entry.id === id) ?? list[0];
  if (!gp) throw new Error('No grease pencil data-block; add one first');
  return gp;
}

export function activeLayer(gp: BlenderGreasePencil, id?: string): BlenderGreasePencilLayer {
  const layer =
    gp.layers.find((entry) => entry.id === id) ??
    gp.layers.find((entry) => entry.id === gp.activeLayerId) ??
    gp.layers[0];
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

export function interpolateStrokes(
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

export function centroid(strokes: BlenderGreasePencilStroke[]): Vec3 {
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

export function mapPoints(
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
