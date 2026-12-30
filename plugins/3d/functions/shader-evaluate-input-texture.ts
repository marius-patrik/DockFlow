import { clamp } from './clamp';
import { dot } from './dot';
import { fbm } from './fbm';
import { hash3 } from './hash3';
import { luminance } from './luminance';
import { mix3 } from './mix3';
import { normalize3 } from './normalize3';
import { sampleEnvironment } from './sample-environment';
import { sampleImage } from './sample-image';
import type { BlenderShaderNode, Vec3 } from './scene-types';
import type { Context, NodeEvalHelpers } from './shader-evaluate-shared';
import { valueNoise } from './value-noise';

/** Input and texture shader nodes (see shader-evaluate.ts). */
export function evaluateInputTextureNode(
  ctx: Context,
  node: BlenderShaderNode,
  helpers: NodeEvalHelpers,
): boolean {
  const { fl, col, vec, put, putF, putC, putV, base, texVector } = helpers;
  const { uv, position, normal, view } = ctx.sample;
  switch (node.type) {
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
    default:
      return false;
  }
  return true;
}
