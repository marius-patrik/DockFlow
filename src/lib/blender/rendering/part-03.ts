/** Part 3 of 4 — split from ../rendering.ts; entry re-exports all parts. */
import type { BlenderCompositorNode, BlenderRenderSettings } from '../scene-types';
import { LOOK_CONTRAST } from './part-02';

/** Colour-management view transform over linear RGB. AgX/Filmic are
 * documented sigmoid approximations; Raw is identity (exposure and
 * gamma still apply except in Raw, matching Blender). */
export function applyViewTransform(
  rgb: [number, number, number],
  settings: BlenderRenderSettings,
): [number, number, number] {
  const colour = settings.colourManagement;
  if (colour.viewTransform === 'raw') return [...rgb];
  const exposure = 2 ** colour.exposure * settings.film.exposure;
  const contrast = LOOK_CONTRAST[colour.look];
  const curve = (value: number, channel: number): number => {
    const x = Math.max(0, value * exposure);
    let y: number;
    switch (colour.viewTransform) {
      case 'agx':
        y = x / (x + 0.55) ** 0.92;
        y = Math.min(1, y * 1.12);
        break;
      case 'filmic':
        y = Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
        break;
      case 'pbrNeutral': {
        const startCompression = 0.8 - 0.04;
        y =
          x < startCompression
            ? x
            : startCompression +
              (1 - startCompression) * (1 - Math.exp(-(x - startCompression) / 0.25));
        break;
      }
      case 'falseColour': {
        const stops: [number, number, number][] = [
          [0, 0, 0.5],
          [0, 0.5, 1],
          [0, 1, 0.5],
          [0.5, 1, 0],
          [1, 1, 0],
          [1, 0.5, 0],
          [1, 0, 0],
          [1, 1, 1],
        ];
        const scaled = Math.min(0.999, Math.max(0, Math.log2(x + 1) / 4)) * (stops.length - 1);
        const index = Math.floor(scaled);
        const fraction = scaled - index;
        const a = stops[index] ?? stops[0]!;
        const b = stops[index + 1] ?? a;
        return (a[channel] ?? 0) + ((b[channel] ?? 0) - (a[channel] ?? 0)) * fraction;
      }
      default:
        y = Math.min(1, x);
    }
    y = (y - 0.5) * contrast + 0.5;
    return Math.min(1, Math.max(0, y)) ** (1 / colour.gamma);
  };
  return [curve(rgb[0], 0), curve(rgb[1], 1), curve(rgb[2], 2)];
}

/** Metadata stamp text for a render slot. */
export function metadataStamp(
  settings: BlenderRenderSettings,
  frame: number,
  sceneName: string,
  cameraName: string,
  notes: string,
  when: Date,
): string {
  if (!settings.output.metadata) return '';
  const planWidth = Math.round((settings.output.width * settings.output.percentage) / 100);
  const planHeight = Math.round((settings.output.height * settings.output.percentage) / 100);
  return [
    `Scene: ${sceneName}`,
    `Camera: ${cameraName}`,
    `Frame: ${frame}`,
    `Engine: ${settings.engine}`,
    `Resolution: ${planWidth}x${planHeight}`,
    `Date: ${when.toISOString().slice(0, 10)}`,
    `Time: ${when.toISOString().slice(11, 19)}`,
    ...(notes ? [`Notes: ${notes}`] : []),
  ].join(' | ');
}

export interface CompositorNodeSpec {
  type: string;
  category: 'input' | 'colour' | 'filter' | 'vector' | 'converter' | 'output';
  inputs: string[];
  outputs: string[];
  implemented: boolean;
}

export const spec = (
  type: string,
  category: CompositorNodeSpec['category'],
  inputs: string[],
  implemented = true,
): CompositorNodeSpec => ({ type, category, inputs, outputs: ['image', 'value'], implemented });

export const COMPOSITOR_CATALOGUE: CompositorNodeSpec[] = [
  spec('renderLayers', 'input', []),
  spec('image', 'input', []),
  spec('movieClip', 'input', [], false),
  spec('mask', 'input', [], false),
  spec('rgb', 'input', []),
  spec('value', 'input', []),
  spec('time', 'input', []),
  spec('sceneTime', 'input', []),
  spec('bokehImage', 'input', [], false),
  spec('texture', 'input', [], false),
  spec('alphaOver', 'colour', ['background', 'foreground', 'factor']),
  spec('colourBalance', 'colour', ['image']),
  spec('colourCorrection', 'colour', ['image']),
  spec('curves', 'colour', ['image']),
  spec('hueCorrect', 'colour', ['image'], false),
  spec('hueSaturationValue', 'colour', ['image']),
  spec('invert', 'colour', ['image']),
  spec('mix', 'colour', ['a', 'b', 'factor']),
  spec('tonemap', 'colour', ['image']),
  spec('zCombine', 'colour', ['a', 'b'], false),
  spec('combineColour', 'colour', ['r', 'g', 'b', 'a']),
  spec('separateColour', 'colour', ['image']),
  spec('setAlpha', 'colour', ['image', 'alpha']),
  spec('premultiplyKey', 'colour', ['image']),
  spec('bilateralBlur', 'filter', ['image'], false),
  spec('blur', 'filter', ['image']),
  spec('bokehBlur', 'filter', ['image'], false),
  spec('defocus', 'filter', ['image'], false),
  spec('denoise', 'filter', ['image'], false),
  spec('despeckle', 'filter', ['image'], false),
  spec('dilateErode', 'filter', ['image']),
  spec('directionalBlur', 'filter', ['image'], false),
  spec('filter', 'filter', ['image'], false),
  spec('glare', 'filter', ['image']),
  spec('inpaint', 'filter', ['image'], false),
  spec('kuwahara', 'filter', ['image'], false),
  spec('pixelate', 'filter', ['image']),
  spec('sunBeams', 'filter', ['image'], false),
  spec('vectorBlur', 'filter', ['image'], false),
  spec('antiAliasing', 'filter', ['image'], false),
  spec('mapUv', 'vector', ['image'], false),
  spec('mapValue', 'vector', ['value']),
  spec('normal', 'vector', ['image'], false),
  spec('normalise', 'vector', ['image']),
  spec('vectorCurves', 'vector', ['image'], false),
  spec('combineXyz', 'vector', ['x', 'y', 'z']),
  spec('separateXyz', 'vector', ['image']),
  spec('mapRange', 'vector', ['value']),
  spec('rotate', 'vector', ['image']),
  spec('scale', 'vector', ['image']),
  spec('translate', 'vector', ['image']),
  spec('transform', 'vector', ['image']),
  spec('flip', 'vector', ['image']),
  spec('crop', 'vector', ['image']),
  spec('lensDistortion', 'vector', ['image'], false),
  spec('movieDistortion', 'vector', ['image'], false),
  spec('planeTrackDeform', 'vector', ['image'], false),
  spec('cornerPin', 'vector', ['image'], false),
  spec('displace', 'vector', ['image'], false),
  spec('idMask', 'vector', ['image'], false),
  spec('cryptomatte', 'vector', ['image'], false),
  spec('doubleEdgeMask', 'vector', ['image'], false),
  spec('boxMask', 'vector', ['image'], false),
  spec('ellipseMask', 'vector', ['image'], false),
  spec('keying', 'vector', ['image'], false),
  spec('keyingScreen', 'vector', ['image'], false),
  spec('colourSpill', 'vector', ['image'], false),
  spec('channelKey', 'vector', ['image'], false),
  spec('chromaKey', 'vector', ['image'], false),
  spec('colourKey', 'vector', ['image'], false),
  spec('differenceKey', 'vector', ['image'], false),
  spec('distanceKey', 'vector', ['image'], false),
  spec('luminanceKey', 'vector', ['image'], false),
  spec('math', 'converter', ['a', 'b']),
  spec('switch', 'converter', ['a', 'b']),
  spec('alphaConvert', 'converter', ['image']),
  spec('colourRamp', 'converter', ['factor']),
  spec('rgbToBw', 'converter', ['image']),
  spec('composite', 'output', ['image']),
  spec('viewer', 'output', ['image']),
  spec('fileOutput', 'output', ['image']),
  spec('splitViewer', 'output', ['a', 'b']),
];

export interface CompositorBuffer {
  width: number;
  height: number;
  /** RGBA float pixels, row-major. */
  data: Float32Array;
}

export const makeBuffer = (width: number, height: number, fill = 0): CompositorBuffer => ({
  width,
  height,
  data: new Float32Array(width * height * 4).fill(fill),
});
export const cloneBuffer = (buffer: CompositorBuffer): CompositorBuffer => ({
  width: buffer.width,
  height: buffer.height,
  data: new Float32Array(buffer.data),
});
export const param = (node: BlenderCompositorNode, name: string, fallback: number): number =>
  typeof node.params[name] === 'number' ? node.params[name] : fallback;

export function mapPixels(
  input: CompositorBuffer,
  fn: (
    r: number,
    g: number,
    b: number,
    a: number,
    x: number,
    y: number,
  ) => [number, number, number, number],
): CompositorBuffer {
  const out = makeBuffer(input.width, input.height);
  for (let y = 0; y < input.height; y++) {
    for (let x = 0; x < input.width; x++) {
      const i = (y * input.width + x) * 4;
      const [r, g, b, a] = fn(
        input.data[i]!,
        input.data[i + 1]!,
        input.data[i + 2]!,
        input.data[i + 3]!,
        x,
        y,
      );
      out.data[i] = r;
      out.data[i + 1] = g;
      out.data[i + 2] = b;
      out.data[i + 3] = a;
    }
  }
  return out;
}

export function boxBlur(input: CompositorBuffer, radius: number): CompositorBuffer {
  const r = Math.max(0, Math.min(32, Math.round(radius)));
  if (r === 0) return cloneBuffer(input);
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let sr = 0,
      sg = 0,
      sb = 0,
      sa = 0,
      count = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        sr += input.data[i]!;
        sg += input.data[i + 1]!;
        sb += input.data[i + 2]!;
        sa += input.data[i + 3]!;
        count++;
      }
    }
    return [sr / count, sg / count, sb / count, sa / count];
  });
}

export function dilateErode(input: CompositorBuffer, distance: number): CompositorBuffer {
  const r = Math.max(0, Math.min(16, Math.round(Math.abs(distance))));
  if (r === 0) return cloneBuffer(input);
  const dilate = distance > 0;
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let best = dilate ? -Infinity : Infinity;
    let pixel: [number, number, number, number] = [0, 0, 0, 0];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        const alpha = input.data[i + 3]!;
        if (dilate ? alpha > best : alpha < best) {
          best = alpha;
          pixel = [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, alpha];
        }
      }
    }
    return pixel;
  });
}

export function resample(
  input: CompositorBuffer,
  fn: (x: number, y: number) => [number, number],
): CompositorBuffer {
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    const [sx, sy] = fn(x, y);
    const px = Math.round(sx);
    const py = Math.round(sy);
    if (px < 0 || py < 0 || px >= input.width || py >= input.height) return [0, 0, 0, 0];
    const i = (py * input.width + px) * 4;
    return [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, input.data[i + 3]!];
  });
}

export function evaluateNode(
  node: BlenderCompositorNode,
  inputs: Map<string, CompositorBuffer>,
  base: CompositorBuffer,
  frame: number,
  warnings: string[],
): CompositorBuffer {
  const first = inputs.get('image') ?? inputs.get('a') ?? inputs.values().next().value ?? base;
  const second = inputs.get('b') ?? inputs.get('foreground') ?? base;
  switch (node.type) {
    case 'renderLayers':
    case 'image':
      return cloneBuffer(base);
    case 'rgb':
      return mapPixels(base, () => [...node.color]);
    case 'value':
    case 'time':
    case 'sceneTime': {
      const value = node.type === 'value' ? param(node, 'value', 0) : frame;
      return mapPixels(base, () => [value, value, value, 1]);
    }
    case 'alphaOver': {
      const background = inputs.get('background') ?? base;
      const foreground = inputs.get('foreground') ?? second;
      const factor = param(node, 'factor', 1);
      return mapPixels(background, (r, g, b, a, x, y) => {
        const i = (y * background.width + x) * 4;
        const fa = Math.min(1, Math.max(0, (foreground.data[i + 3] ?? 0) * factor));
        return [
          (foreground.data[i] ?? 0) * fa + r * (1 - fa),
          (foreground.data[i + 1] ?? 0) * fa + g * (1 - fa),
          (foreground.data[i + 2] ?? 0) * fa + b * (1 - fa),
          fa + a * (1 - fa),
        ];
      });
    }
    case 'mix': {
      const factor = Math.min(1, Math.max(0, param(node, 'factor', 0.5)));
      const a = inputs.get('a') ?? base;
      const b = inputs.get('b') ?? mapPixels(base, () => [...node.color]);
      return mapPixels(a, (r, g, bl, al, x, y) => {
        const i = (y * a.width + x) * 4;
        return [
          r + ((b.data[i] ?? 0) - r) * factor,
          g + ((b.data[i + 1] ?? 0) - g) * factor,
          bl + ((b.data[i + 2] ?? 0) - bl) * factor,
          al + ((b.data[i + 3] ?? 1) - al) * factor,
        ];
      });
    }
    case 'invert':
      return mapPixels(first, (r, g, b, a) => [
        1 - r,
        1 - g,
        1 - b,
        param(node, 'invertAlpha', 0) ? 1 - a : a,
      ]);
    case 'hueSaturationValue': {
      const hue = param(node, 'hue', 0.5) - 0.5;
      const saturation = param(node, 'saturation', 1);
      const value = param(node, 'value', 1);
      const angle = hue * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return mapPixels(first, (r, g, b, a) => {
        const grey = 0.299 * r + 0.587 * g + 0.114 * b;
        const sr = grey + (r - grey) * saturation;
        const sg = grey + (g - grey) * saturation;
        const sb = grey + (b - grey) * saturation;
        return [
          (sr * (0.299 + 0.701 * cos + 0.168 * sin) +
            sg * (0.587 - 0.587 * cos + 0.33 * sin) +
            sb * (0.114 - 0.114 * cos - 0.5 * sin)) *
            value,
          (sr * (0.299 - 0.299 * cos - 0.328 * sin) +
            sg * (0.587 + 0.413 * cos + 0.035 * sin) +
            sb * (0.114 - 0.114 * cos + 0.292 * sin)) *
            value,
          (sr * (0.299 - 0.3 * cos + 1.25 * sin) +
            sg * (0.587 - 0.588 * cos - 1.05 * sin) +
            sb * (0.114 + 0.886 * cos - 0.203 * sin)) *
            value,
          a,
        ];
      });
    }
    case 'colourBalance':
    case 'colourCorrection': {
      const lift = param(node, 'lift', 0);
      const gamma = Math.max(0.01, param(node, 'gamma', 1));
      const gain = param(node, 'gain', 1);
      const saturation = param(node, 'saturation', 1);
      return mapPixels(first, (r, g, b, a) => {
        const apply = (v: number) => Math.max(0, v * gain + lift) ** (1 / gamma);
        const grey = 0.299 * r + 0.587 * g + 0.114 * b;
        return [
          apply(grey + (r - grey) * saturation),
          apply(grey + (g - grey) * saturation),
          apply(grey + (b - grey) * saturation),
          a,
        ];
      });
    }
    case 'curves': {
      const gamma = Math.max(0.01, param(node, 'gamma', 1));
      const black = param(node, 'black', 0);
      const white = Math.max(black + 0.001, param(node, 'white', 1));
      const apply = (v: number) => Math.min(1, Math.max(0, (v - black) / (white - black))) ** gamma;
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'tonemap': {
      const exposure = param(node, 'exposure', 1);
      const apply = (v: number) => 1 - Math.exp(-Math.max(0, v) * exposure);
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'setAlpha': {
      const alpha = param(node, 'alpha', 1);
      return mapPixels(first, (r, g, b) => [r, g, b, alpha]);
    }
    case 'premultiplyKey':
    case 'alphaConvert': {
      const unpremultiply = param(node, 'unpremultiply', 0) > 0;
      return mapPixels(first, (r, g, b, a) =>
        unpremultiply
          ? [a > 0 ? r / a : 0, a > 0 ? g / a : 0, a > 0 ? b / a : 0, a]
          : [r * a, g * a, b * a, a],
      );
    }
    case 'combineColour':
    case 'combineXyz':
      return mapPixels(base, (_r, _g, _b, _a, x, y) => {
        const pick = (socket: string, fallback: number) => {
          const buffer = inputs.get(socket);
          if (!buffer) return param(node, socket, fallback);
          return buffer.data[(y * buffer.width + x) * 4] ?? fallback;
        };
        return [
          pick('r', pick('x', 0)),
          pick('g', pick('y', 0)),
          pick('b', pick('z', 0)),
          pick('a', 1),
        ];
      });
    case 'separateColour':
    case 'separateXyz': {
      const channel = Math.min(3, Math.max(0, Math.round(param(node, 'channel', 0))));
      return mapPixels(first, (r, g, b, a) => {
        const value = [r, g, b, a][channel] ?? 0;
        return [value, value, value, 1];
      });
    }
    case 'blur':
      return boxBlur(first, param(node, 'radius', 1));
    case 'dilateErode':
      return dilateErode(first, param(node, 'distance', 1));
    case 'pixelate': {
      const size = Math.max(1, Math.round(param(node, 'size', 4)));
      return resample(first, (x, y) => [Math.floor(x / size) * size, Math.floor(y / size) * size]);
    }
    case 'glare': {
      const threshold = param(node, 'threshold', 0.8);
      const strength = param(node, 'strength', 1);
      const glow = boxBlur(
        mapPixels(first, (r, g, b, a) => [
          Math.max(0, r - threshold),
          Math.max(0, g - threshold),
          Math.max(0, b - threshold),
          a,
        ]),
        param(node, 'radius', 2),
      );
      return mapPixels(first, (r, g, b, a, x, y) => {
        const i = (y * first.width + x) * 4;
        return [
          r + (glow.data[i] ?? 0) * strength,
          g + (glow.data[i + 1] ?? 0) * strength,
          b + (glow.data[i + 2] ?? 0) * strength,
          a,
        ];
      });
    }
    case 'translate':
      return resample(first, (x, y) => [x - param(node, 'x', 0), y - param(node, 'y', 0)]);
    case 'scale': {
      const sx = Math.max(0.001, param(node, 'x', 1));
      const sy = Math.max(0.001, param(node, 'y', 1));
      const cx = first.width / 2;
      const cy = first.height / 2;
      return resample(first, (x, y) => [cx + (x - cx) / sx, cy + (y - cy) / sy]);
    }
    case 'rotate':
    case 'transform': {
      const angle = param(node, 'angle', 0);
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const cx = first.width / 2;
      const cy = first.height / 2;
      return resample(first, (x, y) => {
        const dx = x - cx - param(node, 'x', 0);
        const dy = y - cy - param(node, 'y', 0);
        return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
      });
    }
    case 'flip': {
      const horizontal = param(node, 'horizontal', 1) > 0;
      const vertical = param(node, 'vertical', 0) > 0;
      return resample(first, (x, y) => [
        horizontal ? first.width - 1 - x : x,
        vertical ? first.height - 1 - y : y,
      ]);
    }
    case 'crop': {
      const minX = param(node, 'minX', 0) * first.width;
      const minY = param(node, 'minY', 0) * first.height;
      const maxX = param(node, 'maxX', 1) * first.width;
      const maxY = param(node, 'maxY', 1) * first.height;
      return mapPixels(first, (r, g, b, a, x, y) =>
        x >= minX && x < maxX && y >= minY && y < maxY ? [r, g, b, a] : [0, 0, 0, 0],
      );
    }
    case 'mapValue':
    case 'mapRange': {
      const fromMin = param(node, 'fromMin', 0);
      const fromMax = param(node, 'fromMax', 1);
      const toMin = param(node, 'toMin', 0);
      const toMax = param(node, 'toMax', 1);
      const apply = (v: number) =>
        toMin + ((v - fromMin) / Math.max(1e-9, fromMax - fromMin)) * (toMax - toMin);
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'normalise':
      return mapPixels(first, (r, g, b, a) => {
        const length = Math.hypot(r, g, b) || 1;
        return [r / length, g / length, b / length, a];
      });
    case 'math': {
      const operation = Math.round(param(node, 'operation', 0));
      const bValue = param(node, 'b', 0);
      const apply = (a: number, b: number) =>
        operation === 1
          ? a - b
          : operation === 2
            ? a * b
            : operation === 3
              ? b === 0
                ? 0
                : a / b
              : operation === 4
                ? Math.min(a, b)
                : operation === 5
                  ? Math.max(a, b)
                  : a + b;
      return mapPixels(first, (r, g, b, a, x, y) => {
        const other = inputs.get('b');
        const i = (y * first.width + x) * 4;
        return [
          apply(r, other ? (other.data[i] ?? bValue) : bValue),
          apply(g, other ? (other.data[i + 1] ?? bValue) : bValue),
          apply(b, other ? (other.data[i + 2] ?? bValue) : bValue),
          a,
        ];
      });
    }
    case 'switch':
      return cloneBuffer(param(node, 'on', 0) > 0 ? second : first);
    case 'colourRamp': {
      const low = param(node, 'low', 0);
      const high = param(node, 'high', 1);
      return mapPixels(first, (r, _g, _b, a) => {
        const t = Math.min(1, Math.max(0, (r - low) / Math.max(1e-9, high - low)));
        return [node.color[0] * t, node.color[1] * t, node.color[2] * t, a];
      });
    }
    case 'rgbToBw':
      return mapPixels(first, (r, g, b, a) => {
        const value = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return [value, value, value, a];
      });
    case 'composite':
    case 'viewer':
    case 'fileOutput':
      return cloneBuffer(first);
    case 'splitViewer': {
      const a = inputs.get('a') ?? base;
      const b = inputs.get('b') ?? base;
      const split = param(node, 'split', 0.5) * a.width;
      return mapPixels(a, (r, g, bl, al, x, y) => {
        if (x < split) return [r, g, bl, al];
        const i = (y * a.width + x) * 4;
        return [b.data[i] ?? 0, b.data[i + 1] ?? 0, b.data[i + 2] ?? 0, b.data[i + 3] ?? 1];
      });
    }
    default:
      warnings.push(`Compositor node ${node.type} is catalogue-only; passed through unchanged.`);
      return cloneBuffer(first);
  }
}

export interface CompositorEvaluation {
  width: number;
  height: number;
  meanColor: [number, number, number, number];
  minValue: number;
  maxValue: number;
  evaluatedNodes: string[];
  warnings: string[];
  /** Output buffer (not serialised by procedures; summary only). */
  buffer: CompositorBuffer;
}
