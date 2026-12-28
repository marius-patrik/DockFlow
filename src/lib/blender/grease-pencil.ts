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

/** Display/export mesh for a Grease Pencil data-block at a frame:
 * visible layers' held keyframe strokes as camera-agnostic ribbons
 * (width = point radius, colour = material stroke colour blended by
 * point/layer opacity), fill strokes as centroid fans, onion-skin
 * ghosts included on request. Restored after union merges dropped it
 * while BlenderViewport/export-gltf kept importing it. */
export function greasePencilMesh(
  data: BlenderGreasePencil,
  frame: number,
  includeGhosts = false,
): import('./scene-types').BlenderMesh {
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const colors: Vec3[] = [];
  const push = (co: Vec3, color: [number, number, number], opacity: number) => {
    vertices.push(co);
    colors.push([
      1 + (color[0] - 1) * opacity,
      1 + (color[1] - 1) * opacity,
      1 + (color[2] - 1) * opacity,
    ]);
    return vertices.length - 1;
  };
  const groups: {
    strokes: BlenderGreasePencilStroke[];
    opacity: number;
    tint?: [number, number, number];
  }[] = [];
  for (const layer of data.layers) {
    if (layer.hide || !layer.useInViewLayer) continue;
    const held = keyframeAt(layer, frame);
    if (held && !held.blank) groups.push({ strokes: held.strokes, opacity: layer.opacity });
    if (includeGhosts && data.onionSkinning.enabled && layer.onionSkinning) {
      for (const key of layer.keyframes
        .filter((k) => k.frame < frame)
        .slice(-data.onionSkinning.before))
        groups.push({
          strokes: key.strokes,
          opacity: data.onionSkinning.opacity,
          tint: data.onionSkinning.beforeColor,
        });
      for (const key of layer.keyframes
        .filter((k) => k.frame > frame)
        .slice(0, data.onionSkinning.after))
        groups.push({
          strokes: key.strokes,
          opacity: data.onionSkinning.opacity,
          tint: data.onionSkinning.afterColor,
        });
    }
  }
  for (const group of groups) {
    for (const stroke of group.strokes) {
      const material = materials.get(stroke.materialId);
      const base =
        group.tint ??
        (stroke.fill && material?.showFill
          ? ([material.fillColor[0], material.fillColor[1], material.fillColor[2]] as [
              number,
              number,
              number,
            ])
          : material
            ? ([material.strokeColor[0], material.strokeColor[1], material.strokeColor[2]] as [
                number,
                number,
                number,
              ])
            : ([0, 0, 0] as [number, number, number]));
      if (stroke.fill && stroke.points.length >= 3) {
        const centroid = stroke.points
          .reduce<Vec3>(
            (acc, p) => [acc[0] + p.position[0], acc[1] + p.position[1], acc[2] + p.position[2]],
            [0, 0, 0],
          )
          .map((v) => v / stroke.points.length) as Vec3;
        const centre = push(centroid, base, group.opacity);
        const ring = stroke.points.map((p) => push(p.position, base, group.opacity * p.opacity));
        ring.forEach((vertex, i) => {
          faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
        });
        continue;
      }
      const pairs: [number, number][] = [];
      stroke.points.forEach((point, i) => {
        const next = stroke.points[
          Math.min(i + 1, stroke.points.length - 1)
        ] as BlenderGreasePencilPoint;
        const prev = stroke.points[Math.max(i - 1, 0)] as BlenderGreasePencilPoint;
        const dir: Vec3 = [
          next.position[0] - prev.position[0],
          next.position[1] - prev.position[1],
          next.position[2] - prev.position[2],
        ];
        const len = Math.hypot(...dir) || 1;
        // Perpendicular in the stroke plane; Z fallback for vertical runs.
        let perp: Vec3 = [-dir[1] / len, dir[0] / len, 0];
        if (Math.hypot(...perp) < 0.01) perp = [1, 0, 0];
        const w = Math.max(point.radius, 0.001);
        const opacity = group.opacity * point.opacity;
        pairs.push([
          push(
            [
              point.position[0] + perp[0] * w,
              point.position[1] + perp[1] * w,
              point.position[2] + perp[2] * w,
            ],
            base,
            opacity,
          ),
          push(
            [
              point.position[0] - perp[0] * w,
              point.position[1] - perp[1] * w,
              point.position[2] - perp[2] * w,
            ],
            base,
            opacity,
          ),
        ]);
      });
      for (let i = 0; i + 1 < pairs.length; i++) {
        const a = pairs[i] as [number, number];
        const b = pairs[i + 1] as [number, number];
        faces.push([a[0], a[1], b[1], b[0]]);
      }
      if (stroke.cyclic && pairs.length > 2) {
        const a = pairs[pairs.length - 1] as [number, number];
        const b = pairs[0] as [number, number];
        faces.push([a[0], a[1], b[1], b[0]]);
      }
    }
  }
  return {
    vertices,
    faces,
    sculpt: { mask: vertices.map(() => 0), faceSets: faces.map(() => 0), colors },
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
    default:
      throw new Error(`Unknown grease pencil operator ${operator}`);
  }
}
