import type { BlenderCompositorNode } from '../scene-types';
import { boxBlur } from './box-blur';
import { cloneBuffer } from './clone-buffer';
import type { CompositorBuffer } from './compositor-catalogue';
import { dilateErode } from './dilate-erode';
import { mapPixels } from './map-pixels';
import { param } from './param';
import { resample } from './resample';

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
