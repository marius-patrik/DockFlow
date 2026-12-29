/** Part 3 of 3 — split from ../grease-pencil.ts; entry re-exports all parts. */
import type {
  BlenderGreasePencil,
  BlenderGreasePencilKeyframe,
  BlenderGreasePencilLayer,
  BlenderGreasePencilModifier,
  BlenderGreasePencilPoint,
  BlenderGreasePencilStroke,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';
import {
  activeGp,
  activeLayer,
  clamp,
  clone,
  createGreasePencil,
  defaultGreasePencilMaterial,
  finite,
  keyframeAt,
  noise,
  normalizeGreasePencils,
  strokeFrom,
  uid,
} from './part-01';
import type {
  GreasePencilOperator,
  GreasePencilOperatorOptions,
  GreasePencilOperatorResult,
} from './part-02';
import {
  captureStroke,
  distanceToSegment,
  editableKeyframe,
  evaluateGreasePencil,
} from './part-02';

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
        return applyGreasePencilOperator(document, 'erase', {
          ...options,
          position: positions[0]!,
        });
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
