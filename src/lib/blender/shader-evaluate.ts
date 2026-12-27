import { sampleEnvironment, sampleImage } from './images';
import { linearToHex, normalizePrincipled } from './materials';
import { expandShaderTree } from './node-groups';
import type {
  BlenderImage,
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderPrincipledBsdf,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  Vec2,
  Vec3,
} from './scene-types';
import { normalizeShaderTree, shaderNodeDef } from './shader-nodes';

/** Shader graph evaluation (slice 22, §8), server-side.
 * A graph evaluates at a shading sample (UV/position/normal/view)
 * to an effective Principled parameter set plus volume/displacement
 * readouts — the same values the viewport, preview and glTF export
 * consume. Procedural textures are deterministic (seeded hash
 * noise), so previews and agents see identical results. */

export type ShaderRayType =
  | 'camera'
  | 'shadow'
  | 'diffuse'
  | 'glossy'
  | 'reflection'
  | 'transmission'
  | 'singular';

export interface ShaderSample {
  uv?: Vec2;
  position?: Vec3;
  normal?: Vec3;
  view?: Vec3;
  vertexColor?: Vec3;
  objectColor?: Vec3;
  attributes?: Record<string, Vec3>;
  time?: number;
  /** Distance to the light (Light Falloff, slice 26). */
  distance?: number;
  /** Ray classification for the Light Path node (slice 26). */
  rayType?: ShaderRayType;
  rayLength?: number;
  rayDepth?: number;
  diffuseDepth?: number;
  glossyDepth?: number;
  transparentDepth?: number;
  transmissionDepth?: number;
}

export interface ShaderClosure {
  baseColor: Vec3;
  metallic: number;
  roughness: number;
  ior: number;
  alpha: number;
  transmissionWeight: number;
  emissionColor: Vec3;
  emissionStrength: number;
  subsurfaceWeight: number;
  sheenWeight: number;
  coatWeight: number;
  volumeColor: Vec3;
  volumeDensity: number;
  weight: number;
}

export interface ShaderEvaluation {
  principled: BlenderPrincipledBsdf;
  closure: ShaderClosure;
  displacement: number;
  volumeDensity: number;
  volumeColor: Vec3;
  nodeCount: number;
  linkCount: number;
}

type Value =
  | { kind: 'float'; value: number }
  | { kind: 'color'; value: Vec3 }
  | { kind: 'vector'; value: Vec3 }
  | { kind: 'shader'; value: ShaderClosure };

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize3 = (a: Vec3): Vec3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};
const luminance = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function hash3(x: number, y: number, z: number): number {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  h = h - Math.floor(h);
  return h;
}
function valueNoise(p: Vec3): number {
  const xi = Math.floor(p[0]);
  const yi = Math.floor(p[1]);
  const zi = Math.floor(p[2]);
  const xf = p[0] - xi;
  const yf = p[1] - yi;
  const zf = p[2] - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const corner = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), u), lerp(corner(0, 1, 0), corner(1, 1, 0), u), v),
    lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), u), lerp(corner(0, 1, 1), corner(1, 1, 1), u), v),
    w,
  );
}
function fbm(p: Vec3, detail: number, roughness: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  const octaves = Math.max(1, Math.min(8, Math.round(detail) + 1));
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise([p[0] * freq, p[1] * freq, p[2] * freq]);
    norm += amp;
    amp *= clamp(roughness, 0.05, 1);
    freq *= 2;
  }
  return sum / norm;
}

function defaultClosure(p: BlenderPrincipledBsdf): ShaderClosure {
  return {
    baseColor: p.baseColor,
    metallic: p.metallic,
    roughness: p.roughness,
    ior: p.ior,
    alpha: p.alpha,
    transmissionWeight: p.transmissionWeight,
    emissionColor: p.emissionColor,
    emissionStrength: p.emissionStrength,
    subsurfaceWeight: p.subsurfaceWeight,
    sheenWeight: p.sheenWeight,
    coatWeight: p.coatWeight,
    volumeColor: [0.5, 0.5, 0.5],
    volumeDensity: 0,
    weight: 1,
  };
}

function blendClosures(a: ShaderClosure, b: ShaderClosure, fac: number): ShaderClosure {
  const t = clamp(fac);
  const num = (x: number, y: number) => lerp(x, y, t);
  return {
    baseColor: mix3(a.baseColor, b.baseColor, t),
    metallic: num(a.metallic, b.metallic),
    roughness: num(a.roughness, b.roughness),
    ior: num(a.ior, b.ior),
    alpha: num(a.alpha, b.alpha),
    transmissionWeight: num(a.transmissionWeight, b.transmissionWeight),
    emissionColor: mix3(a.emissionColor, b.emissionColor, t),
    emissionStrength: num(a.emissionStrength, b.emissionStrength),
    subsurfaceWeight: num(a.subsurfaceWeight, b.subsurfaceWeight),
    sheenWeight: num(a.sheenWeight, b.sheenWeight),
    coatWeight: num(a.coatWeight, b.coatWeight),
    volumeColor: mix3(a.volumeColor, b.volumeColor, t),
    volumeDensity: num(a.volumeDensity, b.volumeDensity),
    weight: num(a.weight, b.weight),
  };
}

interface Context {
  images: BlenderImage[];
  tree: BlenderShaderNodeTree;
  sample: Required<Omit<ShaderSample, 'attributes'>> & { attributes: Record<string, Vec3> };
  principled: BlenderPrincipledBsdf;
  cache: Map<string, Map<string, Value>>;
  visiting: Set<string>;
}

function asFloat(value: Value | undefined, fallback: number): number {
  if (!value) return fallback;
  if (value.kind === 'float') return value.value;
  if (value.kind === 'color' || value.kind === 'vector') return luminance(value.value);
  return fallback;
}
function asColor(value: Value | undefined, fallback: Vec3): Vec3 {
  if (!value) return fallback;
  if (value.kind === 'color' || value.kind === 'vector') return value.value;
  if (value.kind === 'float') return [value.value, value.value, value.value];
  return fallback;
}
function asVector(value: Value | undefined, fallback: Vec3): Vec3 {
  return asColor(value, fallback);
}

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
  const { uv, position, normal, view } = ctx.sample;
  const texVector = (name = 'Vector'): Vec3 => {
    const linked = ctx.tree.links.some((l) => l.toNode === node.id && l.toSocket === name);
    return linked ? vec(name) : [uv[0], uv[1], 0];
  };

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
          node.type === 'principledVolume' ? col('Emission Color', [0, 0, 0]) : base.emissionColor,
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
    case 'textureCoordinate': {
      putV('Generated', [
        clamp(position[0] + 0.5),
        clamp(position[1] + 0.5),
        clamp(position[2] + 0.5),
      ]);
      putV('Normal', normal);
      putV('UV', [uv[0], uv[1], 0]);
      putV('Object', position);
      putV('Camera', view);
      putV('Window', [uv[0], uv[1], 0]);
      const r = dot(normal, view);
      putV(
        'Reflection',
        normalize3([
          2 * r * normal[0] - view[0],
          2 * r * normal[1] - view[1],
          2 * r * normal[2] - view[2],
        ]),
      );
      break;
    }
    case 'geometry': {
      putV('Position', position);
      putV('Normal', normal);
      putV('True Normal', normal);
      putV('Tangent', normalize3([-normal[1], normal[0], 0]));
      putV('Incoming', [-view[0], -view[1], -view[2]]);
      putF('Parametric', uv[0]);
      putF('Backfacing', dot(normal, view) < 0 ? 1 : 0);
      putF('Pointiness', 0.5);
      const rand = hash3(position[0], position[1], position[2]);
      putV('Random Per Island', [rand, rand, rand]);
      break;
    }
    case 'fresnel': {
      const ior = Math.max(1, fl('IOR', 1.45));
      const f0 = ((ior - 1) / (ior + 1)) ** 2;
      putF('Fac', clamp(f0 + (1 - f0) * (1 - clamp(dot(normal, view))) ** 5));
      break;
    }
    case 'layerWeight': {
      const blend = clamp(fl('Blend', 0.5));
      const facing = clamp(dot(normal, view));
      putF('Facing', (1 - facing) ** (1 + blend * 4));
      putF('Fresnel', clamp((1 - facing) ** (5 - blend * 4)));
      break;
    }
    case 'attribute': {
      const name = String(node.props.name ?? '');
      const value = ctx.sample.attributes[name] ?? ctx.sample.vertexColor;
      putC('Color', value);
      putF('Fac', luminance(value));
      putV('Vector', value);
      break;
    }
    case 'vertexColor':
      putC('Color', ctx.sample.vertexColor);
      putF('Alpha', 1);
      break;
    case 'uvMap':
      putV('UV', [uv[0], uv[1], 0]);
      break;
    case 'objectInfo':
      putV('Location', position);
      putC('Color', ctx.sample.objectColor);
      putF('Alpha', 1);
      putF('Object Index', 0);
      putF('Material Index', 0);
      putF('Random', hash3(position[0], position[1], position[2]));
      break;
    case 'cameraData':
      putV('View Vector', view);
      putF('View Z Depth', Math.hypot(...position));
      putF('View Distance', Math.hypot(...position));
      break;
    case 'lightPath': {
      const ray = ctx.sample.rayType;
      putF('Is Camera Ray', ray === 'camera' ? 1 : 0);
      putF('Is Shadow Ray', ray === 'shadow' ? 1 : 0);
      putF('Is Diffuse Ray', ray === 'diffuse' ? 1 : 0);
      putF('Is Glossy Ray', ray === 'glossy' ? 1 : 0);
      putF('Is Singular Ray', ray === 'singular' ? 1 : 0);
      putF('Is Reflection Ray', ray === 'reflection' ? 1 : 0);
      putF('Is Transmission Ray', ray === 'transmission' ? 1 : 0);
      putF('Ray Length', ctx.sample.rayLength);
      putF('Ray Depth', ctx.sample.rayDepth);
      putF('Diffuse Depth', ctx.sample.diffuseDepth);
      putF('Glossy Depth', ctx.sample.glossyDepth);
      putF('Transparent Depth', ctx.sample.transparentDepth);
      putF('Transmission Depth', ctx.sample.transmissionDepth);
      break;
    }
    case 'ambientOcclusion':
      putC('Color', [1, 1, 1]);
      putF('AO', 1);
      break;
    case 'bevel':
      putV('Normal', normal);
      break;
    case 'wireframe':
      putF('Fac', 0);
      break;
    case 'tangent':
      putV('Tangent', normalize3([-normal[1], normal[0], 0]));
      break;
    case 'imageTexture':
    case 'environmentTexture': {
      // Slice 23: sample the real image data-block (props.image is
      // an id or name); node props override sampling settings.
      // Unassigned/missing images show Blender's magenta.
      const p = texVector();
      const ref = typeof node.props.image === 'string' ? node.props.image : '';
      const image = ctx.images.find((i) => i.id === ref) ?? ctx.images.find((i) => i.name === ref);
      if (!image) {
        putC('Color', [0.8, 0.2, 0.8]);
        putF('Alpha', 1);
        break;
      }
      const sampled =
        node.type === 'environmentTexture'
          ? sampleEnvironment(image, p)
          : sampleImage(image, [p[0], p[1]], {
              ...(typeof node.props.extension === 'string'
                ? { extension: node.props.extension as never }
                : {}),
              ...(typeof node.props.interpolation === 'string'
                ? { interpolation: node.props.interpolation as never }
                : {}),
              ...(typeof node.props.colorSpace === 'string'
                ? { colorSpace: node.props.colorSpace as never }
                : {}),
            });
      putC('Color', sampled.color);
      putF('Alpha', sampled.alpha);
      break;
    }
    case 'skyTexture': {
      const elevation = Number(node.props.sunElevation ?? 0.26);
      const horizon: Vec3 = [0.9, 0.75, 0.55];
      const zenith: Vec3 = [0.15, 0.35, 0.8];
      const t = clamp(0.5 + normal[2] * 0.5 + elevation * 0.2);
      putC('Color', mix3(horizon, zenith, t));
      break;
    }
    case 'noiseTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const warped: Vec3 = [
        p[0] * scale + fl('Distortion') * valueNoise(p),
        p[1] * scale,
        p[2] * scale + fl('W'),
      ];
      const fac = fbm(warped, fl('Detail', 2), fl('Roughness', 0.5));
      putF('Fac', fac);
      putC('Color', [
        fac,
        fbm([warped[0] + 10, warped[1], warped[2]], fl('Detail', 2), 0.5),
        fbm([warped[0], warped[1] + 10, warped[2]], fl('Detail', 2), 0.5),
      ]);
      break;
    }
    case 'voronoiTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const cell: Vec3 = [
        Math.floor(p[0] * scale),
        Math.floor(p[1] * scale),
        Math.floor(p[2] * scale),
      ];
      let best = 1e9;
      let second = 1e9;
      let bestCell = cell;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const c: Vec3 = [cell[0] + dx, cell[1] + dy, cell[2] + dz];
            const point: Vec3 = [
              (c[0] + hash3(c[0], c[1], c[2]) * fl('Randomness', 1)) / scale,
              (c[1] + hash3(c[1], c[2], c[0]) * fl('Randomness', 1)) / scale,
              (c[2] + hash3(c[2], c[0], c[1]) * fl('Randomness', 1)) / scale,
            ];
            const d = Math.hypot(p[0] - point[0], p[1] - point[1], p[2] - point[2]) * scale;
            if (d < best) {
              second = best;
              best = d;
              bestCell = c;
            } else if (d < second) second = d;
          }
      const feature = String(node.props.feature ?? 'F1');
      const distance =
        feature === 'F2' ? second : feature === 'distanceToEdge' ? (second - best) / 2 : best;
      putF('Distance', distance);
      putC('Color', [
        hash3(bestCell[0], bestCell[1], bestCell[2]),
        hash3(bestCell[1], bestCell[2], bestCell[0]),
        hash3(bestCell[2], bestCell[0], bestCell[1]),
      ]);
      putV('Position', [bestCell[0] / scale, bestCell[1] / scale, bestCell[2] / scale]);
      putF('W', bestCell[2]);
      break;
    }
    case 'waveTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const rings = node.props.waveType === 'rings';
      const coord = rings
        ? Math.hypot(p[0] - 0.5, p[1] - 0.5, p[2]) * scale * 4
        : (node.props.direction === 'y'
            ? p[1]
            : node.props.direction === 'z'
              ? p[2]
              : node.props.direction === 'diagonal'
                ? (p[0] + p[1]) / 2
                : p[0]) * scale;
      const distorted =
        coord +
        fl('Distortion') *
          fbm(
            [p[0] * scale, p[1] * scale, p[2] * scale],
            fl('Detail', 2),
            fl('Detail Roughness', 0.5),
          );
      const phase = distorted * Math.PI * 2 + fl('Phase Offset');
      const fac =
        node.props.profile === 'saw'
          ? (((phase / (Math.PI * 2)) % 1) + 1) % 1
          : 0.5 + 0.5 * Math.sin(phase);
      putF('Fac', fac);
      putC('Color', [fac, fac, fac]);
      break;
    }
    case 'magicTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const depth = Math.max(0, Math.min(10, Number(node.props.depth ?? 2)));
      let x = p[0] * scale;
      let y = p[1] * scale;
      let z = p[2] * scale;
      for (let i = 0; i < depth; i++) {
        x = Math.sin(x + fl('Distortion', 1) * y);
        y = Math.sin(y + fl('Distortion', 1) * z);
        z = Math.sin(z + fl('Distortion', 1) * x);
      }
      const color: Vec3 = [0.5 + 0.5 * x, 0.5 + 0.5 * y, 0.5 + 0.5 * z];
      putC('Color', color);
      putF('Fac', luminance(color));
      break;
    }
    case 'brickTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const width = Math.max(0.01, fl('Brick Width', 0.5));
      const height = Math.max(0.01, fl('Row Height', 0.25));
      const row = Math.floor((p[1] * scale) / height);
      const offset = row % 2 === 0 ? 0 : width / 2;
      const bx = (((p[0] * scale + offset) % width) + width) % width;
      const by = (((p[1] * scale) % height) + height) % height;
      const mortarSize = fl('Mortar Size', 0.02);
      const mortar = bx < mortarSize || by < mortarSize;
      const pick = hash3(Math.floor((p[0] * scale + offset) / width), row, 0) + fl('Bias') > 0.5;
      putC(
        'Color',
        mortar ? col('Mortar', [0, 0, 0]) : pick ? col('Color1') : col('Color2', [0.2, 0.2, 0.2]),
      );
      putF('Fac', mortar ? 1 : 0);
      break;
    }
    case 'checkerTexture': {
      const p = texVector();
      const scale = fl('Scale', 5);
      const odd =
        (Math.floor(p[0] * scale) + Math.floor(p[1] * scale) + Math.floor(p[2] * scale)) % 2 !== 0;
      putC('Color', odd ? col('Color2', [0.2, 0.2, 0.2]) : col('Color1'));
      putF('Fac', odd ? 1 : 0);
      break;
    }
    case 'gradientTexture': {
      const p = texVector();
      const type = String(node.props.gradientType ?? 'linear');
      let fac: number;
      if (type === 'spherical' || type === 'quadraticSphere')
        fac = clamp(1 - Math.hypot(p[0] - 0.5, p[1] - 0.5, p[2]) * 2);
      else if (type === 'radial')
        fac = (((Math.atan2(p[1] - 0.5, p[0] - 0.5) / (Math.PI * 2)) % 1) + 1) % 1;
      else if (type === 'diagonal') fac = clamp((p[0] + p[1]) / 2);
      else if (type === 'quadratic') fac = clamp(p[0]) ** 2;
      else if (type === 'easing') fac = clamp(p[0]) ** 2 * (3 - 2 * clamp(p[0]));
      else fac = clamp(p[0]);
      if (type === 'quadraticSphere') fac = fac ** 2;
      putF('Fac', fac);
      putC('Color', [fac, fac, fac]);
      break;
    }
    case 'whiteNoiseTexture': {
      const p = texVector();
      const value = hash3(
        Math.floor(p[0] * 100),
        Math.floor(p[1] * 100),
        Math.floor(p[2] * 100) + fl('W'),
      );
      putF('Value', value);
      putC('Color', [value, hash3(p[1], p[2], p[0]), hash3(p[2], p[0], p[1])]);
      break;
    }
    case 'gaborTexture': {
      const p = texVector();
      const wave = Math.sin(
        (p[0] * Math.cos(fl('Orientation')) + p[1] * Math.sin(fl('Orientation'))) *
          fl('Frequency', 5) *
          Math.PI *
          2 +
          fl('Phase Offset', 0.25),
      );
      const envelope = Math.exp(-((p[0] - 0.5) ** 2 + (p[1] - 0.5) ** 2) * fl('Scale', 5));
      const value = 0.5 + 0.5 * wave * envelope;
      putF('Value', value);
      putF('Phase', wave);
      putC('Color', [value, value, value]);
      break;
    }
    case 'background': {
      const color = col('Color', [0.05, 0.05, 0.05]);
      put('Background', {
        kind: 'shader',
        value: {
          ...base,
          baseColor: color,
          emissionColor: color,
          emissionStrength: Math.max(0, fl('Strength', 1)),
          alpha: 1,
        },
      });
      break;
    }
    case 'lightFalloff': {
      const strength = fl('Strength', 100);
      const smooth = Math.max(0, fl('Smooth'));
      const d = Math.max(0.01, ctx.sample.distance);
      putF('Quadratic', strength / (d * d + smooth));
      putF('Linear', strength / (d + smooth));
      putF('Constant', strength);
      break;
    }
    case 'iesTexture': {
      // Deterministic downward lobe: full strength straight down,
      // cosine falloff to the horizon, nothing above it.
      const linked = ctx.tree.links.some((l) => l.toNode === node.id && l.toSocket === 'Vector');
      const dir = normalize3(linked ? vec('Vector') : [0, 0, -1]);
      const cosDown = clamp(-dir[2]);
      putF('Fac', cosDown ** 1.5);
      break;
    }
    case 'mixColor': {
      const a = col('A', [0.5, 0.5, 0.5]);
      const b = col('B', [0.5, 0.5, 0.5]);
      const fac = node.props.clampFactor === false ? fl('Fac', 0.5) : clamp(fl('Fac', 0.5));
      const blend = String(node.props.blendType ?? 'mix');
      const per = (fn: (x: number, y: number) => number): Vec3 => [
        fn(a[0], b[0]),
        fn(a[1], b[1]),
        fn(a[2], b[2]),
      ];
      let blended: Vec3;
      switch (blend) {
        case 'multiply':
          blended = per((x, y) => x * y);
          break;
        case 'screen':
          blended = per((x, y) => 1 - (1 - x) * (1 - y));
          break;
        case 'overlay':
          blended = per((x, y) => (x < 0.5 ? 2 * x * y : 1 - 2 * (1 - x) * (1 - y)));
          break;
        case 'darken':
          blended = per(Math.min);
          break;
        case 'lighten':
          blended = per(Math.max);
          break;
        case 'add':
          blended = per((x, y) => x + y);
          break;
        case 'subtract':
          blended = per((x, y) => x - y);
          break;
        case 'difference':
          blended = per((x, y) => Math.abs(x - y));
          break;
        case 'softLight':
          blended = per((x, y) => (1 - 2 * y) * x * x + 2 * y * x);
          break;
        case 'linearLight':
          blended = per((x, y) => x + 2 * y - 1);
          break;
        case 'divide':
          blended = per((x, y) => (y === 0 ? x : x / y));
          break;
        default:
          blended = b;
      }
      putC('Result', mix3(a, blended, fac));
      break;
    }
    case 'colorRamp': {
      const stops = node.stops ?? [
        { position: 0, color: [0, 0, 0] as Vec3 },
        { position: 1, color: [1, 1, 1] as Vec3 },
      ];
      const fac = clamp(fl('Fac', 0.5));
      let color = stops[stops.length - 1]?.color ?? [1, 1, 1];
      for (let i = 0; i < stops.length - 1; i++) {
        const lo = stops[i] as { position: number; color: Vec3 };
        const hi = stops[i + 1] as { position: number; color: Vec3 };
        if (fac >= lo.position && fac <= hi.position) {
          let t =
            hi.position === lo.position ? 0 : (fac - lo.position) / (hi.position - lo.position);
          if (node.props.interpolation === 'constant') t = 0;
          else if (node.props.interpolation === 'ease') t = t * t * (3 - 2 * t);
          color = mix3(lo.color, hi.color, t);
          break;
        }
      }
      if (fac < (stops[0]?.position ?? 0)) color = stops[0]?.color ?? color;
      putC('Color', color);
      putF('Alpha', 1);
      break;
    }
    case 'hueSaturation': {
      const color = col('Color');
      const gray = luminance(color);
      const sat = fl('Saturation', 1);
      const value = fl('Value', 1);
      const shifted: Vec3 = [
        clamp((gray + (color[0] - gray) * sat) * value),
        clamp((gray + (color[1] - gray) * sat) * value),
        clamp((gray + (color[2] - gray) * sat) * value),
      ];
      putC('Color', mix3(color, shifted, clamp(fl('Fac', 1))));
      break;
    }
    case 'brightContrast': {
      const color = col('Color');
      const bright = fl('Bright');
      const contrast = fl('Contrast');
      putC('Color', color.map((x) => clamp((x - 0.5) * (1 + contrast) + 0.5 + bright)) as Vec3);
      break;
    }
    case 'gamma': {
      const color = col('Color');
      const gamma = Math.max(0.01, fl('Gamma', 1));
      putC('Color', color.map((x) => Math.max(0, x) ** gamma) as Vec3);
      break;
    }
    case 'invertColor': {
      const color = col('Color');
      putC('Color', mix3(color, [1 - color[0], 1 - color[1], 1 - color[2]], clamp(fl('Fac', 1))));
      break;
    }
    case 'rgbCurves': {
      const color = col('Color');
      const lift = Number(node.props.lift ?? 0);
      const gamma = Math.max(0.01, Number(node.props.gamma ?? 1));
      const gain = Number(node.props.gain ?? 1);
      const curved = color.map((x) => clamp((Math.max(0, x) ** gamma + lift) * gain)) as Vec3;
      putC('Color', mix3(color, curved, clamp(fl('Fac', 1))));
      break;
    }
    case 'combineColor':
      putC('Color', [fl('Red'), fl('Green'), fl('Blue')]);
      break;
    case 'separateColor': {
      const color = col('Color');
      putF('Red', color[0]);
      putF('Green', color[1]);
      putF('Blue', color[2]);
      break;
    }
    case 'rgb':
      putC('Color', col('Color'));
      break;
    case 'value':
      putF('Value', fl('Value', 0.5));
      break;
    case 'math': {
      const a = fl('Value', 0.5);
      const b = fl('Value_001', 0.5);
      const c3 = fl('Value_002', 0.5);
      const op = String(node.props.operation ?? 'add');
      let result: number;
      switch (op) {
        case 'subtract':
          result = a - b;
          break;
        case 'multiply':
          result = a * b;
          break;
        case 'divide':
          result = b === 0 ? 0 : a / b;
          break;
        case 'multiplyAdd':
          result = a * b + c3;
          break;
        case 'power':
          result = Math.abs(a) ** b;
          break;
        case 'logarithm':
          result = a > 0 && b > 0 && b !== 1 ? Math.log(a) / Math.log(b) : 0;
          break;
        case 'sqrt':
          result = Math.sqrt(Math.max(0, a));
          break;
        case 'inverseSqrt':
          result = a > 0 ? 1 / Math.sqrt(a) : 0;
          break;
        case 'absolute':
          result = Math.abs(a);
          break;
        case 'exponent':
          result = Math.exp(a);
          break;
        case 'minimum':
          result = Math.min(a, b);
          break;
        case 'maximum':
          result = Math.max(a, b);
          break;
        case 'lessThan':
          result = a < b ? 1 : 0;
          break;
        case 'greaterThan':
          result = a > b ? 1 : 0;
          break;
        case 'sign':
          result = Math.sign(a);
          break;
        case 'compare':
          result = Math.abs(a - b) <= c3 ? 1 : 0;
          break;
        case 'smoothMinimum':
          result =
            Math.min(a, b) -
            Math.log(1 + Math.exp(-Math.abs(a - b) / Math.max(c3, 1e-6))) * Math.max(c3, 1e-6);
          break;
        case 'smoothMaximum':
          result =
            Math.max(a, b) +
            Math.log(1 + Math.exp(-Math.abs(a - b) / Math.max(c3, 1e-6))) * Math.max(c3, 1e-6);
          break;
        case 'round':
          result = Math.round(a);
          break;
        case 'floor':
          result = Math.floor(a);
          break;
        case 'ceil':
          result = Math.ceil(a);
          break;
        case 'truncate':
          result = Math.trunc(a);
          break;
        case 'fraction':
          result = a - Math.floor(a);
          break;
        case 'modulo':
          result = b === 0 ? 0 : ((a % b) + b) % b;
          break;
        case 'wrap':
          result = b === c3 ? a : c3 + ((((a - c3) % (b - c3)) + (b - c3)) % (b - c3));
          break;
        case 'snap':
          result = b === 0 ? a : Math.round(a / b) * b;
          break;
        case 'pingPong':
          result = b === 0 ? 0 : Math.abs((((a % (2 * b)) + 2 * b) % (2 * b)) - b);
          break;
        case 'sine':
          result = Math.sin(a);
          break;
        case 'cosine':
          result = Math.cos(a);
          break;
        case 'tangent':
          result = Math.tan(a);
          break;
        case 'arcsine':
          result = Math.asin(clamp(a, -1, 1));
          break;
        case 'arccosine':
          result = Math.acos(clamp(a, -1, 1));
          break;
        case 'arctangent':
          result = Math.atan(a);
          break;
        case 'arctan2':
          result = Math.atan2(a, b);
          break;
        case 'hyperbolicSine':
          result = Math.sinh(a);
          break;
        case 'hyperbolicCosine':
          result = Math.cosh(a);
          break;
        case 'hyperbolicTangent':
          result = Math.tanh(a);
          break;
        case 'toRadians':
          result = (a * Math.PI) / 180;
          break;
        case 'toDegrees':
          result = (a * 180) / Math.PI;
          break;
        default:
          result = a + b;
      }
      putF('Value', node.props.useClamp ? clamp(result) : result);
      break;
    }
    case 'vectorMath': {
      const a = vec('Vector');
      const b = vec('Vector_001');
      const op = String(node.props.operation ?? 'add');
      const per = (fn: (x: number, y: number) => number): Vec3 => [
        fn(a[0], b[0]),
        fn(a[1], b[1]),
        fn(a[2], b[2]),
      ];
      let vector: Vec3 = a;
      let value = 0;
      switch (op) {
        case 'subtract':
          vector = per((x, y) => x - y);
          break;
        case 'multiply':
          vector = per((x, y) => x * y);
          break;
        case 'divide':
          vector = per((x, y) => (y === 0 ? 0 : x / y));
          break;
        case 'crossProduct':
          vector = [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
          ];
          break;
        case 'dotProduct':
          value = dot(a, b);
          vector = [value, value, value];
          break;
        case 'distance':
          value = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          vector = [value, value, value];
          break;
        case 'length':
          value = Math.hypot(...a);
          vector = [value, value, value];
          break;
        case 'scale':
          vector = a.map((x) => x * fl('Scale', 1)) as Vec3;
          break;
        case 'normalize':
          vector = normalize3(a);
          break;
        case 'absolute':
          vector = a.map(Math.abs) as Vec3;
          break;
        case 'minimum':
          vector = per(Math.min);
          break;
        case 'maximum':
          vector = per(Math.max);
          break;
        case 'floor':
          vector = a.map(Math.floor) as Vec3;
          break;
        case 'ceil':
          vector = a.map(Math.ceil) as Vec3;
          break;
        case 'fraction':
          vector = a.map((x) => x - Math.floor(x)) as Vec3;
          break;
        case 'modulo':
          vector = per((x, y) => (y === 0 ? 0 : ((x % y) + y) % y));
          break;
        case 'sine':
          vector = a.map(Math.sin) as Vec3;
          break;
        case 'cosine':
          vector = a.map(Math.cos) as Vec3;
          break;
        case 'tangent':
          vector = a.map(Math.tan) as Vec3;
          break;
        case 'reflect': {
          const d = dot(a, normalize3(b));
          const n = normalize3(b);
          vector = [a[0] - 2 * d * n[0], a[1] - 2 * d * n[1], a[2] - 2 * d * n[2]];
          break;
        }
        case 'project': {
          const d = dot(b, b) === 0 ? 0 : dot(a, b) / dot(b, b);
          vector = [b[0] * d, b[1] * d, b[2] * d];
          break;
        }
        default:
          vector = per((x, y) => x + y);
      }
      putV('Vector', vector);
      putF('Value', value || Math.hypot(...vector));
      break;
    }
    case 'mapRange': {
      const value = fl('Value');
      const fromMin = fl('From Min');
      const fromMax = fl('From Max', 1);
      let t = fromMax === fromMin ? 0 : (value - fromMin) / (fromMax - fromMin);
      const type = String(node.props.interpolationType ?? 'linear');
      if (type === 'stepped')
        t = Math.floor(clamp(t) * Math.max(1, fl('Steps', 4))) / Math.max(1, fl('Steps', 4));
      else if (type === 'smoothstep') t = clamp(t) ** 2 * (3 - 2 * clamp(t));
      else if (type === 'smootherstep') t = clamp(t) ** 3 * (clamp(t) * (clamp(t) * 6 - 15) + 10);
      if (node.props.clamp !== false) t = clamp(t);
      putF('Result', lerp(fl('To Min'), fl('To Max', 1), t));
      break;
    }
    case 'clamp': {
      const value = fl('Value');
      const lo = Math.min(fl('Min'), fl('Max', 1));
      const hi = Math.max(fl('Min'), fl('Max', 1));
      putF(
        'Result',
        node.props.clampType === 'range'
          ? clamp(value, lo, hi)
          : clamp(value, fl('Min'), fl('Max', 1)),
      );
      break;
    }
    case 'rgbToBw':
      putF('Val', luminance(col('Color')));
      break;
    case 'blackbody': {
      const t = clamp(fl('Temperature', 1500) / 6500);
      putC('Color', [1, clamp(0.35 + t * 0.6), clamp(t * t)]);
      break;
    }
    case 'wavelength': {
      const w = fl('Wavelength', 500);
      const hue = clamp((700 - w) / 320);
      putC('Color', [
        clamp(1.5 - Math.abs(hue * 6 - 3)),
        clamp(1.5 - Math.abs(hue * 6 - 2)),
        clamp(1.5 - Math.abs(hue * 6 - 4)),
      ]);
      break;
    }
    case 'floatCurve': {
      const lift = Number(node.props.lift ?? 0);
      const gamma = Math.max(0.01, Number(node.props.gamma ?? 1));
      const gain = Number(node.props.gain ?? 1);
      putF(
        'Value',
        lerp(fl('Value'), (Math.max(0, fl('Value')) ** gamma + lift) * gain, clamp(fl('Fac', 1))),
      );
      break;
    }
    case 'combineXYZ':
      putV('Vector', [fl('X'), fl('Y'), fl('Z')]);
      break;
    case 'separateXYZ': {
      const vector = vec('Vector');
      putF('X', vector[0]);
      putF('Y', vector[1]);
      putF('Z', vector[2]);
      break;
    }
    case 'mapping': {
      const vector = vec('Vector');
      const location = vec('Location');
      const rotation = vec('Rotation');
      const scale = vec('Scale', [1, 1, 1]);
      const cosZ = Math.cos(rotation[2]);
      const sinZ = Math.sin(rotation[2]);
      const rotated: Vec3 = [
        vector[0] * cosZ - vector[1] * sinZ,
        vector[0] * sinZ + vector[1] * cosZ,
        vector[2],
      ];
      putV('Vector', [
        rotated[0] * scale[0] + location[0],
        rotated[1] * scale[1] + location[1],
        rotated[2] * scale[2] + location[2],
      ]);
      break;
    }
    case 'bump': {
      const height = fl('Height');
      const strength = fl('Strength', 1) * fl('Distance', 1) * (node.props.invert ? -1 : 1);
      putV(
        'Normal',
        normalize3([normal[0] + (height - 0.5) * strength * 0.2, normal[1], normal[2]]),
      );
      break;
    }
    case 'normalMap': {
      const color = col('Color', [0.5, 0.5, 1]);
      const strength = fl('Strength', 1);
      putV(
        'Normal',
        normalize3([
          normal[0] + (color[0] * 2 - 1) * strength,
          normal[1] + (color[1] * 2 - 1) * strength,
          normal[2] * Math.max(0.1, color[2] * 2 - 1),
        ]),
      );
      break;
    }
    case 'displacement': {
      const amount = (fl('Height') - fl('Midlevel', 0.5)) * fl('Scale', 1);
      putV('Displacement', [normal[0] * amount, normal[1] * amount, normal[2] * amount]);
      break;
    }
    case 'vectorDisplacement': {
      const vector = vec('Vector');
      const mid = fl('Midlevel');
      const scale = fl('Scale', 1);
      putV('Displacement', vector.map((x) => (x - mid) * scale) as Vec3);
      break;
    }
    case 'vectorRotate': {
      const vector = vec('Vector');
      const center = vec('Center');
      const angle = fl('Angle');
      const axis = normalize3(vec('Axis', [0, 0, 1]));
      const rel: Vec3 = [vector[0] - center[0], vector[1] - center[1], vector[2] - center[2]];
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const cross: Vec3 = [
        axis[1] * rel[2] - axis[2] * rel[1],
        axis[2] * rel[0] - axis[0] * rel[2],
        axis[0] * rel[1] - axis[1] * rel[0],
      ];
      const d = dot(axis, rel);
      putV('Vector', [
        center[0] + rel[0] * cos + cross[0] * sin + axis[0] * d * (1 - cos),
        center[1] + rel[1] * cos + cross[1] * sin + axis[1] * d * (1 - cos),
        center[2] + rel[2] * cos + cross[2] * sin + axis[2] * d * (1 - cos),
      ]);
      break;
    }
    case 'vectorTransform':
      putV('Vector', vec('Vector'));
      break;
    case 'normal': {
      const n = normalize3(vec('Normal', [0, 0, 1]));
      putV('Normal', n);
      putF('Dot', dot(n, normal));
      break;
    }
    case 'reroute': {
      const value = inputValue(ctx, node, 'Input');
      putC('Output', asColor(value, [0.8, 0.8, 0.8]));
      break;
    }
    case 'script':
      putC('Color', col('Color'));
      break;
    default:
      break;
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
