/** Part 2 of 3 — split from ../grease-pencil.ts; entry re-exports all parts. */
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
} from '../scene-types';
import type {
  GreasePencilBrush,
  GreasePencilBrushSettings,
  GreasePencilSculptBrush,
} from './part-01';
import {
  activeGp,
  centroid,
  clamp,
  clone,
  finite,
  GREASE_PENCIL_BRUSHES,
  interpolateStrokes,
  keyframeAt,
  lineArtStrokes,
  mapPoints,
  noise,
  point,
  strokeFrom,
  uid,
} from './part-01';

export function applyModifier(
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
): import('.././scene-types').BlenderMesh {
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

export function distanceToSegment(pointValue: Vec3, a: Vec3, b: Vec3): number {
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

export function editableKeyframe(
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
