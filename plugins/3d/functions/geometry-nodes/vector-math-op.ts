import type { Vec3 } from '../scene-types';

export function vectorMathOp(op: string, a: Vec3, b: Vec3): { vector: Vec3; value: number } {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = Math.hypot(a[0], a[1], a[2]);
  switch (op) {
    case 'subtract':
      return { vector: [a[0] - b[0], a[1] - b[1], a[2] - b[2]], value: 0 };
    case 'multiply':
      return { vector: [a[0] * b[0], a[1] * b[1], a[2] * b[2]], value: 0 };
    case 'divide':
      return {
        vector: [b[0] ? a[0] / b[0] : 0, b[1] ? a[1] / b[1] : 0, b[2] ? a[2] / b[2] : 0],
        value: 0,
      };
    case 'crossProduct':
      return {
        vector: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
        value: 0,
      };
    case 'project': {
      const d = b[0] ** 2 + b[1] ** 2 + b[2] ** 2;
      const s = d ? dot / d : 0;
      return { vector: [b[0] * s, b[1] * s, b[2] * s], value: 0 };
    }
    case 'reflect': {
      const bl = Math.hypot(b[0], b[1], b[2]) || 1;
      const n: Vec3 = [b[0] / bl, b[1] / bl, b[2] / bl];
      const d = 2 * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]);
      return { vector: [a[0] - d * n[0], a[1] - d * n[1], a[2] - d * n[2]], value: 0 };
    }
    case 'dotProduct':
      return { vector: [dot, dot, dot], value: dot };
    case 'distance': {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      return { vector: [d, d, d], value: d };
    }
    case 'length':
      return { vector: [len, len, len], value: len };
    case 'normalize': {
      const l = len || 1;
      return { vector: [a[0] / l, a[1] / l, a[2] / l], value: len };
    }
    case 'scale':
      return { vector: [a[0] * b[0], a[1] * b[0], a[2] * b[0]], value: 0 };
    case 'absolute':
      return { vector: [Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2])], value: 0 };
    case 'minimum':
      return {
        vector: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
        value: 0,
      };
    case 'maximum':
      return {
        vector: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
        value: 0,
      };
    case 'floor':
      return { vector: [Math.floor(a[0]), Math.floor(a[1]), Math.floor(a[2])], value: 0 };
    case 'ceil':
      return { vector: [Math.ceil(a[0]), Math.ceil(a[1]), Math.ceil(a[2])], value: 0 };
    case 'fraction':
      return { vector: a.map((v) => v - Math.floor(v)) as Vec3, value: 0 };
    case 'modulo':
      return {
        vector: a.map((v, i) =>
          b[i] ? ((v % (b[i] as number)) + (b[i] as number)) % (b[i] as number) : 0,
        ) as Vec3,
        value: 0,
      };
    case 'snap':
      return {
        vector: a.map((v, i) =>
          b[i] ? Math.round(v / (b[i] as number)) * (b[i] as number) : v,
        ) as Vec3,
        value: 0,
      };
    case 'sine':
      return { vector: a.map(Math.sin) as Vec3, value: 0 };
    case 'cosine':
      return { vector: a.map(Math.cos) as Vec3, value: 0 };
    case 'tangent':
      return { vector: a.map(Math.tan) as Vec3, value: 0 };
    default:
      return { vector: [a[0] + b[0], a[1] + b[1], a[2] + b[2]], value: 0 };
  }
}
