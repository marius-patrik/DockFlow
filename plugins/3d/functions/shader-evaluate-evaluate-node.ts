import { asColor } from './as-color';
import { asFloat } from './as-float';
import { asVector } from './as-vector';
import { blendClosures } from './blend-closures';
import { clamp } from './clamp';
import { defaultClosure } from './default-closure';
import { dot } from './dot';
import type { BlenderShaderNode, Vec3 } from './scene-types';
import { evaluateColorVectorNode } from './shader-evaluate-color-vector';
import { convert } from './shader-evaluate-convert';
import { evaluateInputTextureNode } from './shader-evaluate-input-texture';
import { inputValue } from './shader-evaluate-input-value';
import type { Context, NodeEvalHelpers, ShaderClosure, Value } from './shader-evaluate-shared';
import { shaderNodeDef } from './shader-node-def';

export function evaluateNode(ctx: Context, node: BlenderShaderNode): Map<string, Value> {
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
