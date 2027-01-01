/**
 * VRML97 (.wrl) model parser (PCB slice 41, .agents/requirements/kicad-view3d-models.md).
 * Transform/Shape/Material with IndexedFaceSet, Box, Sphere, Cylinder and
 * Cone geometry, tessellated server-side into ModelMeshes. KiCad .wrl
 * convention is millimetres, y-up; converted to z-up model space
 * (x, y, z) -> (x, -z, y). `unit: 'm'` opts into metres. Unknown nodes
 * are skipped and counted in diagnostics; corrupt input yields
 * diagnostics + no meshes so the scene keeps its placeholder box.
 */
import { boxMesh } from './box-mesh';
import type { ModelMesh, ParsedModel, Vec3 } from './model-mesh';
import { triangulatePolygon } from './triangulate-polygon';

interface VrmlNode {
  type: string;
  fields: Map<string, VrmlValue>;
}
type VrmlValue = number[] | string[] | VrmlNode[] | boolean | string;

const MAX_TOKENS = 4_000_000;

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length && tokens.length < MAX_TOKENS) {
    const ch = text[i]!;
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (/\s|,/.test(ch)) {
      i += 1;
      continue;
    }
    if ('{}[]'.includes(ch)) {
      tokens.push(ch);
      i += 1;
      continue;
    }
    if (ch === '"') {
      let value = '"';
      i += 1;
      while (i < text.length && text[i] !== '"') value += text[i++];
      tokens.push(`${value}"`);
      i += 1;
      continue;
    }
    let token = '';
    while (i < text.length && !/[\s,{}[\]#]/.test(text[i]!)) token += text[i++];
    if (token) tokens.push(token);
  }
  return tokens;
}

class Parser {
  private pos = 0;
  readonly defs = new Map<string, VrmlNode>();
  skipped = 0;
  constructor(private readonly tokens: string[]) {}

  private peek(): string | undefined {
    return this.tokens[this.pos];
  }
  private take(): string | undefined {
    return this.tokens[this.pos++];
  }

  parseScene(): VrmlNode[] {
    const nodes: VrmlNode[] = [];
    while (this.pos < this.tokens.length) {
      const node = this.parseNode();
      if (node) nodes.push(node);
      else this.pos += 1;
    }
    return nodes;
  }

  private parseNode(): VrmlNode | null {
    const token = this.peek();
    if (token === 'DEF') {
      this.take();
      const name = this.take() ?? '';
      const node = this.parseNode();
      if (node) this.defs.set(name, node);
      return node;
    }
    if (token === 'USE') {
      this.take();
      const name = this.take() ?? '';
      return this.defs.get(name) ?? null;
    }
    if (!token || !/^[A-Za-z]/.test(token)) return null;
    const type = this.take()!;
    if (this.peek() !== '{') {
      // ROUTE / EXTERNPROTO / field-less statement: skip to a node start.
      this.skipped += 1;
      return null;
    }
    this.take();
    const fields = new Map<string, VrmlValue>();
    while (this.peek() && this.peek() !== '}') {
      const field = this.take()!;
      if (field === '}') break;
      fields.set(field, this.parseFieldValue());
    }
    this.take(); // }
    return { type, fields };
  }

  private parseFieldValue(): VrmlValue {
    const token = this.peek();
    if (token === '[') {
      this.take();
      const numbers: number[] = [];
      const strings: string[] = [];
      const nodes: VrmlNode[] = [];
      while (this.peek() && this.peek() !== ']') {
        const next = this.peek()!;
        if (next === 'DEF' || next === 'USE' || /^[A-Za-z]/.test(next)) {
          const node = this.parseNode();
          if (node) nodes.push(node);
          else this.take();
        } else if (next.startsWith('"')) {
          strings.push(this.take()!.slice(1, -1));
        } else {
          const value = Number(this.take());
          if (Number.isFinite(value)) numbers.push(value);
        }
      }
      this.take(); // ]
      if (nodes.length) return nodes;
      if (strings.length) return strings;
      return numbers;
    }
    if (
      token === 'DEF' ||
      token === 'USE' ||
      (token !== undefined && /^[A-Za-z]/.test(token) && token !== 'TRUE' && token !== 'FALSE')
    ) {
      const node = this.parseNode();
      return node ? [node] : [];
    }
    if (token === 'TRUE' || token === 'FALSE') {
      this.take();
      return token === 'TRUE';
    }
    if (token?.startsWith('"')) return this.take()!.slice(1, -1);
    // Bare number run (vec/colour fields are fixed arity; read until a
    // field name or closing brace — numbers are consumed greedily but a
    // following identifier ends the run).
    const numbers: number[] = [];
    while (this.peek() !== undefined && /^[+-]?[0-9.]/.test(this.peek()!)) {
      const value = Number(this.take());
      if (Number.isFinite(value)) numbers.push(value);
      if (numbers.length >= 4) break;
    }
    return numbers;
  }
}

const numbers = (node: VrmlNode, field: string): number[] => {
  const value = node.fields.get(field);
  return Array.isArray(value) && typeof value[0] === 'number' ? (value as number[]) : [];
};
const childNodes = (node: VrmlNode, field: string): VrmlNode[] => {
  const value = node.fields.get(field);
  return Array.isArray(value) && typeof value[0] === 'object' ? (value as VrmlNode[]) : [];
};

type Mat4 = number[]; // row-major 4x4
const identity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const multiply = (a: Mat4, b: Mat4): Mat4 => {
  const out = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r += 1)
    for (let c = 0; c < 4; c += 1)
      for (let k = 0; k < 4; k += 1) out[r * 4 + c]! += a[r * 4 + k]! * b[k * 4 + c]!;
  return out;
};
const apply = (m: Mat4, v: Vec3): Vec3 => [
  m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2] + m[3]!,
  m[4]! * v[0] + m[5]! * v[1] + m[6]! * v[2] + m[7]!,
  m[8]! * v[0] + m[9]! * v[1] + m[10]! * v[2] + m[11]!,
];

function transformMatrix(node: VrmlNode): Mat4 {
  const t = numbers(node, 'translation');
  const s = numbers(node, 'scale');
  const r = numbers(node, 'rotation');
  const center = numbers(node, 'center');
  let m = identity();
  const translate = (x: number, y: number, z: number): Mat4 => [
    1,
    0,
    0,
    x,
    0,
    1,
    0,
    y,
    0,
    0,
    1,
    z,
    0,
    0,
    0,
    1,
  ];
  m = multiply(m, translate(t[0] ?? 0, t[1] ?? 0, t[2] ?? 0));
  if (center.length >= 3) m = multiply(m, translate(center[0]!, center[1]!, center[2]!));
  if (r.length >= 4) {
    const [ax, ay, az, angle] = r as [number, number, number, number];
    const len = Math.hypot(ax, ay, az) || 1;
    const [x, y, z] = [ax / len, ay / len, az / len];
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ic = 1 - c;
    m = multiply(m, [
      c + x * x * ic,
      x * y * ic - z * sn,
      x * z * ic + y * sn,
      0,
      y * x * ic + z * sn,
      c + y * y * ic,
      y * z * ic - x * sn,
      0,
      z * x * ic - y * sn,
      z * y * ic + x * sn,
      c + z * z * ic,
      0,
      0,
      0,
      0,
      1,
    ]);
  }
  if (s.length >= 3) m = multiply(m, [s[0]!, 0, 0, 0, 0, s[1]!, 0, 0, 0, 0, s[2]!, 0, 0, 0, 0, 1]);
  if (center.length >= 3) m = multiply(m, translate(-center[0]!, -center[1]!, -center[2]!));
  return m;
}

const rgbToHex = (rgb: number[]): string =>
  `#${rgb
    .slice(0, 3)
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Tessellate a VRML primitive (y-up local space) into vertices/faces. */
function primitiveGeometry(node: VrmlNode): { vertices: Vec3[]; faces: ModelMesh['faces'] } | null {
  if (node.type === 'Box') {
    const size = numbers(node, 'size');
    const mesh = boxMesh('box', [0, 0, 0], [size[0] ?? 2, size[1] ?? 2, size[2] ?? 2]);
    return { vertices: mesh.vertices, faces: mesh.faces };
  }
  const segments = 24;
  const vertices: Vec3[] = [];
  const faces: ModelMesh['faces'] = [];
  if (node.type === 'Sphere') {
    const radius = numbers(node, 'radius')[0] ?? 1;
    const rings = 12;
    for (let ring = 0; ring <= rings; ring += 1) {
      const phi = (ring / rings) * Math.PI;
      for (let seg = 0; seg < segments; seg += 1) {
        const theta = (seg / segments) * Math.PI * 2;
        vertices.push([
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi),
          radius * Math.sin(phi) * Math.sin(theta),
        ]);
      }
    }
    for (let ring = 0; ring < rings; ring += 1)
      for (let seg = 0; seg < segments; seg += 1) {
        const a = ring * segments + seg;
        const b = ring * segments + ((seg + 1) % segments);
        faces.push(...triangulatePolygon(vertices, [a, b, b + segments, a + segments]));
      }
    return { vertices, faces };
  }
  if (node.type === 'Cylinder' || node.type === 'Cone') {
    const height = numbers(node, 'height')[0] ?? 2;
    const bottomRadius =
      node.type === 'Cone'
        ? (numbers(node, 'bottomRadius')[0] ?? 1)
        : (numbers(node, 'radius')[0] ?? 1);
    const topRadius = node.type === 'Cone' ? 0 : bottomRadius;
    for (let seg = 0; seg < segments; seg += 1) {
      const theta = (seg / segments) * Math.PI * 2;
      vertices.push([bottomRadius * Math.cos(theta), -height / 2, bottomRadius * Math.sin(theta)]);
      vertices.push([topRadius * Math.cos(theta), height / 2, topRadius * Math.sin(theta)]);
    }
    const bottomCenter = vertices.length;
    vertices.push([0, -height / 2, 0]);
    const topCenter = vertices.length;
    vertices.push([0, height / 2, 0]);
    for (let seg = 0; seg < segments; seg += 1) {
      const next = (seg + 1) % segments;
      faces.push(...triangulatePolygon(vertices, [seg * 2, next * 2, next * 2 + 1, seg * 2 + 1]));
      faces.push(...triangulatePolygon(vertices, [bottomCenter, next * 2, seg * 2]));
      if (topRadius > 0)
        faces.push(...triangulatePolygon(vertices, [topCenter, seg * 2 + 1, next * 2 + 1]));
    }
    return { vertices, faces };
  }
  return null;
}

/** Parse a VRML97 model file into triangulated meshes (mm, z-up). */
export function parseVrmlModel(text: string, options: { unit?: 'mm' | 'm' } = {}): ParsedModel {
  const diagnostics: string[] = [];
  if (!text.includes('#VRML')) diagnostics.push('missing #VRML header; parsing anyway');
  const parser = new Parser(tokenize(text));
  const roots = parser.parseScene();
  const scale = options.unit === 'm' ? 1000 : 1;
  const meshes: ModelMesh[] = [];
  let shapeIndex = 0;

  const walk = (node: VrmlNode, matrix: Mat4) => {
    if (node.type === 'Transform' || node.type === 'Group' || node.type === 'Anchor') {
      const local = node.type === 'Transform' ? multiply(matrix, transformMatrix(node)) : matrix;
      for (const child of childNodes(node, 'children')) walk(child, local);
      return;
    }
    if (node.type !== 'Shape') {
      parser.skipped += 1;
      for (const field of ['children', 'geometry', 'appearance'])
        for (const child of childNodes(node, field)) walk(child, matrix);
      return;
    }
    shapeIndex += 1;
    let colour: string | undefined;
    let opacity: number | undefined;
    for (const appearance of childNodes(node, 'appearance'))
      for (const material of childNodes(appearance, 'material')) {
        const diffuse = numbers(material, 'diffuseColor');
        if (diffuse.length >= 3) colour = rgbToHex(diffuse);
        const transparency = numbers(material, 'transparency')[0];
        if (transparency !== undefined) opacity = Math.max(0, Math.min(1, 1 - transparency));
      }
    for (const geometry of childNodes(node, 'geometry')) {
      let vertices: Vec3[] = [];
      let faces: ModelMesh['faces'] = [];
      if (geometry.type === 'IndexedFaceSet') {
        for (const coord of childNodes(geometry, 'coord')) {
          const points = numbers(coord, 'point');
          for (let i = 0; i + 2 < points.length; i += 3)
            vertices.push([points[i]!, points[i + 1]!, points[i + 2]!]);
        }
        const index = numbers(geometry, 'coordIndex');
        let polygon: number[] = [];
        const flush = () => {
          if (polygon.length >= 3) faces.push(...triangulatePolygon(vertices, polygon));
          polygon = [];
        };
        for (const entry of index) {
          if (entry < 0) flush();
          else if (entry < vertices.length) polygon.push(entry);
        }
        flush();
      } else {
        const primitive = primitiveGeometry(geometry);
        if (!primitive) {
          parser.skipped += 1;
          continue;
        }
        vertices = primitive.vertices;
        faces = primitive.faces;
      }
      if (!faces.length) continue;
      // VRML y-up -> model z-up, then the accumulated Transform matrix is
      // in VRML space, so apply it before conversion.
      const placed = vertices.map((v) => {
        const [x, y, z] = apply(matrix, v);
        return [x * scale, -z * scale, y * scale] as Vec3;
      });
      meshes.push({
        name: `shape-${shapeIndex}`,
        vertices: placed,
        faces,
        ...(colour ? { colour } : {}),
        ...(opacity !== undefined ? { opacity } : {}),
      });
    }
  };
  for (const root of roots) walk(root, identity());
  if (parser.skipped) diagnostics.push(`${parser.skipped} unsupported VRML node(s) skipped`);
  if (!meshes.length) diagnostics.push('VRML file contained no tessellatable geometry');
  return { meshes, diagnostics };
}
