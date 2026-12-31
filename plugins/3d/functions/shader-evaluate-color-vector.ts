import { asColor } from './as-color';
import { clamp } from './clamp';
import { dot } from './dot';
import { lerp } from './lerp';
import { luminance } from './luminance';
import { mix3 } from './mix3';
import { normalize3 } from './normalize3';
import type { BlenderShaderNode, Vec3 } from './scene-types';
import type { Context, NodeEvalHelpers } from './shader-evaluate-shared';

/** Color, converter, vector and layout shader nodes. */
export function evaluateColorVectorNode(
  ctx: Context,
  node: BlenderShaderNode,
  helpers: NodeEvalHelpers,
): boolean {
  const { fl, col, vec, putF, putC, putV, input } = helpers;
  const { normal } = ctx.sample;
  switch (node.type) {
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
      const value = input('Input');
      putC('Output', asColor(value, [0.8, 0.8, 0.8]));
      break;
    }
    case 'script':
      putC('Color', col('Color'));
      break;
    default:
      return false;
  }
  return true;
}
