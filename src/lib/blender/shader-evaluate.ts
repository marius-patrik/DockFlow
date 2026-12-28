import { linearToHex, normalizePrincipled } from './materials';
import { expandShaderTree } from './node-groups';
import type {
  BlenderImage,
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderPrincipledBsdf,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  Vec3,
} from './scene-types';
import { evaluateColorVectorNode } from './shader-evaluate-color-vector';
import { evaluateInputTextureNode } from './shader-evaluate-input-texture';
import {
  asColor,
  asFloat,
  asVector,
  blendClosures,
  type Context,
  clamp,
  defaultClosure,
  dot,
  type NodeEvalHelpers,
  normalize3,
  type ShaderClosure,
  type ShaderEvaluation,
  type ShaderSample,
  type Value,
} from './shader-evaluate-shared';
import { normalizeShaderTree, shaderNodeDef } from './shader-nodes';

export type {
  ShaderClosure,
  ShaderEvaluation,
  ShaderRayType,
  ShaderSample,
} from './shader-evaluate-shared';
/** Shader graph evaluation (slice 22, §8), server-side.
 * A graph evaluates at a shading sample (UV/position/normal/view)
 * to an effective Principled parameter set plus volume/displacement
 * readouts — the same values the viewport, preview and glTF export
 * consume. Procedural textures are deterministic (seeded hash
 * noise), so previews and agents see identical results. */

export function evaluateShaderTree(
  material: BlenderMaterial,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): ShaderEvaluation {
  const principled = normalizePrincipled(material.principled);
  const tree = material.nodeTree
    ? expandShaderTree(normalizeShaderTree(material.nodeTree, groups), groups)
    : { nodes: [], links: [] };
  const ctx: Context = {
    images,
    tree,
    principled,
    cache: new Map(),
    visiting: new Set(),
    sample: {
      uv: sample.uv ?? [0.5, 0.5],
      position: sample.position ?? [0, 0, 0],
      normal: normalize3(sample.normal ?? [0, 0, 1]),
      view: normalize3(sample.view ?? [0, 0, 1]),
      vertexColor: sample.vertexColor ?? [1, 1, 1],
      objectColor: sample.objectColor ?? [1, 1, 1],
      attributes: sample.attributes ?? {},
      time: sample.time ?? 0,
      distance: sample.distance ?? 1,
      rayType: sample.rayType ?? 'camera',
      rayLength: sample.rayLength ?? 0,
      rayDepth: sample.rayDepth ?? 0,
      diffuseDepth: sample.diffuseDepth ?? 0,
      glossyDepth: sample.glossyDepth ?? 0,
      transparentDepth: sample.transparentDepth ?? 0,
      transmissionDepth: sample.transmissionDepth ?? 0,
    },
  };
  const output = tree.nodes.find((n) => n.type === 'output');
  let closure = defaultClosure(principled);
  let displacement = 0;
  if (material.useNodes && output) {
    const surface = inputValue(ctx, output, 'Surface');
    if (surface?.kind === 'shader') closure = surface.value;
    const volume = inputValue(ctx, output, 'Volume');
    if (volume?.kind === 'shader') {
      closure = {
        ...closure,
        volumeColor: volume.value.volumeColor,
        volumeDensity: volume.value.volumeDensity,
      };
    }
    const disp = inputValue(ctx, output, 'Displacement');
    if (disp) displacement = asVector(disp, [0, 0, 0])[2];
  }
  const effective = normalizePrincipled({
    ...principled,
    baseColor: closure.baseColor,
    metallic: clamp(closure.metallic),
    roughness: clamp(closure.roughness),
    ior: Math.max(1, closure.ior),
    alpha: clamp(closure.alpha),
    transmissionWeight: clamp(closure.transmissionWeight),
    emissionColor: closure.emissionColor,
    emissionStrength: Math.max(0, closure.emissionStrength),
    subsurfaceWeight: clamp(closure.subsurfaceWeight),
    sheenWeight: clamp(closure.sheenWeight),
    coatWeight: clamp(closure.coatWeight),
  });
  return {
    principled: effective,
    closure,
    displacement,
    volumeDensity: closure.volumeDensity,
    volumeColor: closure.volumeColor,
    nodeCount: tree.nodes.length,
    linkCount: tree.links.length,
  };
}

/** Evaluates any shader tree (material/world/light, slice 26) at a
 * sample: expands node groups, reads the named output node's
 * Surface/Volume closures. Principled defaults seed closures that
 * do not set every field. */
export function evaluateNodeTree(
  treeInput: BlenderShaderNodeTree | undefined,
  outputType: string,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
  principledInput?: BlenderPrincipledBsdf,
): { closure: ShaderClosure; displacement: number; nodeCount: number; linkCount: number } {
  const principled = normalizePrincipled(principledInput);
  const tree = treeInput
    ? expandShaderTree(normalizeShaderTree(treeInput, groups), groups)
    : { nodes: [], links: [] };
  const ctx: Context = {
    images,
    tree,
    principled,
    cache: new Map(),
    visiting: new Set(),
    sample: {
      uv: sample.uv ?? [0.5, 0.5],
      position: sample.position ?? [0, 0, 0],
      normal: normalize3(sample.normal ?? [0, 0, 1]),
      view: normalize3(sample.view ?? [0, 0, 1]),
      vertexColor: sample.vertexColor ?? [1, 1, 1],
      objectColor: sample.objectColor ?? [1, 1, 1],
      attributes: sample.attributes ?? {},
      time: sample.time ?? 0,
      distance: sample.distance ?? 1,
      rayType: sample.rayType ?? 'camera',
      rayLength: sample.rayLength ?? 0,
      rayDepth: sample.rayDepth ?? 0,
      diffuseDepth: sample.diffuseDepth ?? 0,
      glossyDepth: sample.glossyDepth ?? 0,
      transparentDepth: sample.transparentDepth ?? 0,
      transmissionDepth: sample.transmissionDepth ?? 0,
    },
  };
  const output = tree.nodes.find((n) => n.type === outputType);
  let closure = defaultClosure(principled);
  let displacement = 0;
  if (output) {
    const surface = inputValue(ctx, output, 'Surface');
    if (surface?.kind === 'shader') closure = surface.value;
    const volume = inputValue(ctx, output, 'Volume');
    if (volume?.kind === 'shader') {
      closure = {
        ...closure,
        volumeColor: volume.value.volumeColor,
        volumeDensity: volume.value.volumeDensity,
        emissionColor:
          closure.emissionStrength > 0 ? closure.emissionColor : volume.value.emissionColor,
        emissionStrength: Math.max(closure.emissionStrength, volume.value.emissionStrength),
      };
    }
    const disp = inputValue(ctx, output, 'Displacement');
    if (disp) displacement = asVector(disp, [0, 0, 0])[2];
  }
  return { closure, displacement, nodeCount: tree.nodes.length, linkCount: tree.links.length };
}

/** Material copy whose Principled values are the evaluated graph
 * result — viewport/preview/glTF consume this. */
export function effectiveMaterial(
  material: BlenderMaterial,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): BlenderMaterial {
  if (!material.useNodes || !material.nodeTree) return material;
  return {
    ...material,
    principled: evaluateShaderTree(material, sample, images, groups).principled,
  };
}

function inputValue(ctx: Context, node: BlenderShaderNode, socket: string): Value | undefined {
  const link = ctx.tree.links.find((l) => l.toNode === node.id && l.toSocket === socket);
  if (link) {
    const from = ctx.tree.nodes.find((n) => n.id === link.fromNode);
    if (from) return evaluateNode(ctx, from).get(link.fromSocket);
  }
  const def = shaderNodeDef(node.type)?.inputs.find((s) => s.name === socket);
  if (!def || def.type === 'shader') return undefined;
  const raw = node.inputs[socket] ?? def.default ?? 0;
  if (def.type === 'float') return { kind: 'float', value: raw as number };
  return { kind: def.type, value: raw as Vec3 };
}

function evaluateNode(ctx: Context, node: BlenderShaderNode): Map<string, Value> {
  const cached = ctx.cache.get(node.id);
  if (cached) return cached;
  if (ctx.visiting.has(node.id)) return new Map();
  ctx.visiting.add(node.id);
  const out = new Map<string, Value>();
  const def = shaderNodeDef(node.type);
  if (node.muted && def) {
    // Muted: pass the first compatible input through each output.
    for (const socket of def.outputs) {
      const input =
        def.inputs.find((i) => i.type === socket.type) ??
        def.inputs.find((i) => i.type !== 'shader' && socket.type !== 'shader');
      const value = input ? inputValue(ctx, node, input.name) : undefined;
      if (value) out.set(socket.name, convert(value, socket.type));
    }
    ctx.visiting.delete(node.id);
    ctx.cache.set(node.id, out);
    return out;
  }
  const fl = (name: string, fallback = 0) => asFloat(inputValue(ctx, node, name), fallback);
  const col = (name: string, fallback: Vec3 = [0.8, 0.8, 0.8]) =>
    asColor(inputValue(ctx, node, name), fallback);
  const vec = (name: string, fallback: Vec3 = [0, 0, 0]) =>
    asVector(inputValue(ctx, node, name), fallback);
  const shaderIn = (name: string): ShaderClosure => {
    const value = inputValue(ctx, node, name);
    return value?.kind === 'shader' ? value.value : defaultClosure(ctx.principled);
  };
  const put = (name: string, value: Value) => out.set(name, value);
  const putF = (name: string, value: number) => put(name, { kind: 'float', value });
  const putC = (name: string, value: Vec3) => put(name, { kind: 'color', value });
  const putV = (name: string, value: Vec3) => put(name, { kind: 'vector', value });
  const putS = (closure: ShaderClosure) => put('BSDF', { kind: 'shader', value: closure });
  const base = defaultClosure(ctx.principled);
  const { uv, normal, view } = ctx.sample;
  const texVector = (name = 'Vector'): Vec3 => {
    const linked = ctx.tree.links.some((l) => l.toNode === node.id && l.toSocket === name);
    return linked ? vec(name) : [uv[0], uv[1], 0];
  };

  const helpers: NodeEvalHelpers = {
    fl,
    col,
    vec,
    shaderIn,
    put,
    putF,
    putC,
    putV,
    putS,
    base,
    texVector,
    input: (name) => inputValue(ctx, node, name),
  };
  if (
    !evaluateInputTextureNode(ctx, node, helpers) &&
    !evaluateColorVectorNode(ctx, node, helpers)
  ) {
    switch (node.type) {
      case 'principled': {
        putS({
          ...base,
          baseColor: col('Base Color'),
          metallic: clamp(fl('Metallic')),
          roughness: clamp(fl('Roughness', 0.5)),
          ior: Math.max(1, fl('IOR', 1.5)),
          alpha: clamp(fl('Alpha', 1)),
          transmissionWeight: clamp(fl('Transmission Weight')),
          subsurfaceWeight: clamp(fl('Subsurface Weight')),
          sheenWeight: clamp(fl('Sheen Weight')),
          coatWeight: clamp(fl('Coat Weight')),
          emissionColor: col('Emission Color', [0, 0, 0]),
          emissionStrength: Math.max(0, fl('Emission Strength', 1)),
          weight: clamp(fl('Weight', 1)),
        });
        break;
      }
      case 'diffuse':
        putS({
          ...base,
          baseColor: col('Color'),
          metallic: 0,
          roughness: clamp(0.5 + fl('Roughness') * 0.5),
          transmissionWeight: 0,
        });
        break;
      case 'glossy':
        putS({
          ...base,
          baseColor: col('Color', [1, 1, 1]),
          metallic: 1,
          roughness: clamp(fl('Roughness', 0.2)),
        });
        break;
      case 'glass':
      case 'refraction':
        putS({
          ...base,
          baseColor: col('Color', [1, 1, 1]),
          metallic: 0,
          roughness: clamp(fl('Roughness')),
          ior: Math.max(1, fl('IOR', 1.45)),
          transmissionWeight: 1,
          alpha: node.type === 'glass' ? 0.15 : 0.4,
        });
        break;
      case 'transparent':
        putS({ ...base, baseColor: col('Color', [1, 1, 1]), alpha: 0 });
        break;
      case 'translucent':
        putS({ ...base, baseColor: col('Color'), subsurfaceWeight: 1, roughness: 0.8 });
        break;
      case 'emission':
        putS({
          ...base,
          baseColor: [0, 0, 0],
          emissionColor: col('Color', [1, 1, 1]),
          emissionStrength: Math.max(0, fl('Strength', 1)),
        });
        break;
      case 'holdout':
        putS({ ...base, baseColor: [0, 0, 0], alpha: 0, emissionStrength: 0 });
        break;
      case 'toon': {
        const shade = clamp(dot(normal, view)) > fl('Size', 0.5) ? 1 : 0.35 + fl('Smooth') * 0.3;
        const color = col('Color');
        putS({
          ...base,
          baseColor: [color[0] * shade, color[1] * shade, color[2] * shade],
          roughness: 1,
        });
        break;
      }
      case 'velvet':
      case 'sheen':
        putS({
          ...base,
          baseColor: col('Color'),
          sheenWeight: 1,
          roughness: clamp(fl('Roughness', 0.5)),
        });
        break;
      case 'principledHair':
        putS({
          ...base,
          baseColor: col('Color'),
          roughness: clamp(fl('Roughness', 0.3)),
          ior: Math.max(1, fl('IOR', 1.55)),
        });
        break;
      case 'volumeAbsorption':
      case 'volumeScatter':
      case 'principledVolume': {
        const density = Math.max(0, fl('Density', 1));
        putS({
          ...base,
          volumeColor: col('Color', [0.5, 0.5, 0.5]),
          volumeDensity: density,
          emissionColor:
            node.type === 'principledVolume'
              ? col('Emission Color', [0, 0, 0])
              : base.emissionColor,
          emissionStrength:
            node.type === 'principledVolume'
              ? Math.max(0, fl('Emission Strength'))
              : base.emissionStrength,
        });
        break;
      }
      case 'mixShader':
        put('Shader', {
          kind: 'shader',
          value: blendClosures(shaderIn('Shader'), shaderIn('Shader_001'), fl('Fac', 0.5)),
        });
        break;
      case 'addShader': {
        const a = shaderIn('Shader');
        const b = shaderIn('Shader_001');
        put('Shader', {
          kind: 'shader',
          value: {
            ...blendClosures(a, b, 0.5),
            emissionColor: [
              a.emissionColor[0] * a.emissionStrength + b.emissionColor[0] * b.emissionStrength,
              a.emissionColor[1] * a.emissionStrength + b.emissionColor[1] * b.emissionStrength,
              a.emissionColor[2] * a.emissionStrength + b.emissionColor[2] * b.emissionStrength,
            ],
            emissionStrength: 1,
            alpha: clamp(a.alpha + b.alpha),
          },
        });
        break;
      }
      default:
        break;
    }
  }
  ctx.visiting.delete(node.id);
  ctx.cache.set(node.id, out);
  return out;
}

function convert(value: Value, type: 'shader' | 'color' | 'float' | 'vector'): Value {
  if (value.kind === type) return value;
  if (type === 'float') return { kind: 'float', value: asFloat(value, 0) };
  if (type === 'color') return { kind: 'color', value: asColor(value, [0, 0, 0]) };
  if (type === 'vector') return { kind: 'vector', value: asVector(value, [0, 0, 0]) };
  return value;
}

/** Deterministic UV-space preview thumbnail: evaluated base
 * colour (+ emission) on a grid, as SVG. */
export function shaderPreviewSvg(
  material: BlenderMaterial,
  size = 160,
  cells = 16,
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): string {
  const cell = size / cells;
  const rects: string[] = [];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const evaluation = evaluateShaderTree(
        material,
        {
          uv: [(x + 0.5) / cells, 1 - (y + 0.5) / cells],
          position: [(x + 0.5) / cells - 0.5, (y + 0.5) / cells - 0.5, 0],
        },
        images,
        groups,
      );
      const p = evaluation.principled;
      const color: Vec3 = [
        clamp(p.baseColor[0] + p.emissionColor[0] * p.emissionStrength),
        clamp(p.baseColor[1] + p.emissionColor[1] * p.emissionStrength),
        clamp(p.baseColor[2] + p.emissionColor[2] * p.emissionStrength),
      ];
      rects.push(
        `<rect x="${(x * cell).toFixed(1)}" y="${(y * cell).toFixed(1)}" width="${(cell + 0.5).toFixed(1)}" height="${(cell + 0.5).toFixed(1)}" fill="${linearToHex(color)}" fill-opacity="${clamp(p.alpha, 0.15, 1)}"/>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rects.join('')}</svg>`;
}
