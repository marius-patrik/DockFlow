import type {
  BlenderGeometryNodeGroup,
  BlenderGeometrySocketValue,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';
import type { Field, FieldContext, FieldValue, GeometryValue } from './part-01';
import { cloneGeometry, MAX_VERTICES } from './part-01';

export const rotateVec = (v: Vec3, euler: Vec3): Vec3 => {
  const [x, y, z] = euler;
  let [a, b, c] = v;
  let t = b * Math.cos(x) - c * Math.sin(x);
  c = b * Math.sin(x) + c * Math.cos(x);
  b = t;
  t = a * Math.cos(y) + c * Math.sin(y);
  c = -a * Math.sin(y) + c * Math.cos(y);
  a = t;
  t = a * Math.cos(z) - b * Math.sin(z);
  b = a * Math.sin(z) + b * Math.cos(z);
  return [t, b, c];
};

export function transformMesh(
  mesh: BlenderMesh,
  translation: Vec3,
  rotation: Vec3,
  scale: Vec3,
): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => {
      const scaled: Vec3 = [v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]];
      const rotated = rotateVec(scaled, rotation);
      return [
        rotated[0] + translation[0],
        rotated[1] + translation[1],
        rotated[2] + translation[2],
      ];
    }),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    ...(mesh.faceMaterialIndices ? { faceMaterialIndices: [...mesh.faceMaterialIndices] } : {}),
  };
}

export function realizeGeometry(input: GeometryValue, warnings: string[] = []): GeometryValue {
  const out = cloneGeometry(input);
  out.instances = [];
  for (const instance of input.instances) {
    if (out.mesh.vertices.length + instance.mesh.vertices.length > MAX_VERTICES) {
      warnings.push(`Realize Instances capped at ${MAX_VERTICES} vertices`);
      break;
    }
    const base = out.mesh.vertices.length;
    const baked = transformMesh(
      instance.mesh,
      instance.position,
      instance.rotation,
      instance.scale,
    );
    out.mesh.vertices.push(...baked.vertices);
    for (const face of baked.faces) out.mesh.faces.push(face.map((v) => v + base));
    if (baked.faceMaterialIndices) {
      out.mesh.faceMaterialIndices = [
        ...(out.mesh.faceMaterialIndices ??
          out.mesh.faces.slice(0, -baked.faces.length).map(() => 0)),
        ...baked.faceMaterialIndices,
      ];
    }
    // Point attributes extend with defaults over realized vertices.
    for (const attr of Object.values(out.attributes)) {
      if (attr.domain !== 'point') continue;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      while (attr.values.length < out.mesh.vertices.length) attr.values.push(fallback);
    }
  }
  return out;
}

export function joinGeometries(
  a: GeometryValue,
  b: GeometryValue,
  warnings: string[],
): GeometryValue {
  const out = cloneGeometry(a);
  const base = out.mesh.vertices.length;
  if (base + b.mesh.vertices.length > MAX_VERTICES)
    warnings.push(`Join Geometry capped at ${MAX_VERTICES} vertices`);
  const verts = b.mesh.vertices.slice(0, Math.max(0, MAX_VERTICES - base));
  out.mesh.vertices.push(...verts.map((v) => [...v] as Vec3));
  for (const face of b.mesh.faces) {
    if (face.every((v) => v < verts.length)) out.mesh.faces.push(face.map((v) => v + base));
  }
  for (const [name, attr] of Object.entries(b.attributes)) {
    const existing = out.attributes[name];
    if (existing && existing.domain === attr.domain && existing.type === attr.type) {
      existing.values.push(...attr.values);
    } else if (!existing) {
      const pad =
        attr.domain === 'point'
          ? base
          : attr.domain === 'face'
            ? a.mesh.faces.length
            : a.instances.length;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      out.attributes[name] = {
        ...attr,
        values: [...Array.from({ length: pad }, () => fallback), ...attr.values],
      };
    }
  }
  out.instances.push(...cloneGeometry(b).instances);
  return out;
}

export function gridMesh(size: Vec3, vx: number, vy: number): BlenderMesh {
  const nx = Math.max(2, Math.min(256, Math.floor(vx)));
  const ny = Math.max(2, Math.min(256, Math.floor(vy)));
  const vertices: Vec3[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      vertices.push([
        (i / (nx - 1) - 0.5) * size[0],
        0,
        (j / (ny - 1) - 0.5) * size[2] || (j / (ny - 1) - 0.5) * size[1],
      ]);
  const faces: number[][] = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      faces.push([a, a + nx, a + nx + 1, a + 1]);
    }
  return { vertices, faces };
}

export function circleMesh(count: number, radius: number): BlenderMesh {
  const n = Math.max(3, Math.min(1024, Math.floor(count)));
  const vertices: Vec3[] = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * radius, 0, Math.sin(t) * radius] as Vec3;
  });
  return { vertices, faces: [vertices.map((_, i) => i)] };
}

export interface EvalEnv {
  document: BlenderSceneDocument;
  object: BlenderObject | null;
  inputGeometry: GeometryValue;
  interfaceInputs: Record<string, BlenderGeometrySocketValue>;
  group: BlenderGeometryNodeGroup;
  warnings: string[];
  viewer: GeometryValue | null;
  isViewport: boolean;
  frame: number;
}

export function mathOp(op: string, a: number, b: number): number {
  switch (op) {
    case 'subtract':
      return a - b;
    case 'multiply':
      return a * b;
    case 'divide':
      return b === 0 ? 0 : a / b;
    case 'power':
      return a ** b;
    case 'logarithm':
      return a > 0 && b > 0 && b !== 1 ? Math.log(a) / Math.log(b) : 0;
    case 'sqrt':
      return Math.sqrt(Math.max(0, a));
    case 'inverseSqrt':
      return a > 0 ? 1 / Math.sqrt(a) : 0;
    case 'absolute':
      return Math.abs(a);
    case 'exponent':
      return Math.exp(a);
    case 'minimum':
      return Math.min(a, b);
    case 'maximum':
      return Math.max(a, b);
    case 'lessThan':
      return a < b ? 1 : 0;
    case 'greaterThan':
      return a > b ? 1 : 0;
    case 'sign':
      return Math.sign(a);
    case 'compare':
      return Math.abs(a - b) < 1e-6 ? 1 : 0;
    case 'smoothMinimum': {
      const k = Math.max(0.0001, b);
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
      return b * (1 - h) + a * h - k * h * (1 - h);
    }
    case 'smoothMaximum':
      return -mathOp('smoothMinimum', -a, -b);
    case 'round':
      return Math.round(a);
    case 'floor':
      return Math.floor(a);
    case 'ceil':
      return Math.ceil(a);
    case 'truncate':
      return Math.trunc(a);
    case 'fraction':
      return a - Math.floor(a);
    case 'modulo':
      return b === 0 ? 0 : ((a % b) + b) % b;
    case 'wrap':
      return b === 0 ? a : ((a % b) + b) % b;
    case 'snap':
      return b === 0 ? a : Math.round(a / b) * b;
    case 'pingPong': {
      if (b === 0) return 0;
      const t = Math.abs(a) % (2 * b);
      return t > b ? 2 * b - t : t;
    }
    case 'sine':
      return Math.sin(a);
    case 'cosine':
      return Math.cos(a);
    case 'tangent':
      return Math.tan(a);
    case 'arcsine':
      return Math.asin(Math.max(-1, Math.min(1, a)));
    case 'arccosine':
      return Math.acos(Math.max(-1, Math.min(1, a)));
    case 'arctangent':
      return Math.atan(a);
    case 'arctan2':
      return Math.atan2(a, b);
    case 'sinh':
      return Math.sinh(a);
    case 'cosh':
      return Math.cosh(a);
    case 'tanh':
      return Math.tanh(a);
    case 'radians':
      return (a * Math.PI) / 180;
    case 'degrees':
      return (a * 180) / Math.PI;
    default:
      return a + b;
  }
}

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

export const fieldOf = (fn: (ctx: FieldContext) => FieldValue): Field => fn;
