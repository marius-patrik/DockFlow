/** Part 2 of 3 — split from ../import.ts; entry re-exports all parts. */
import type { CadSketchEntity } from '../../cad-types';
import type { CadImportUnit, CadImportedBody, CadImportedMesh } from './part-01';
import { capMesh, PLY_TYPES } from './part-01';

export function parsePly(bytes: Uint8Array): CadImportedMesh {
  const headerEndMarker = new TextEncoder().encode('end_header');
  let headerEnd = -1;
  for (let i = 0; i + headerEndMarker.length < bytes.length && i < 65536; i++) {
    if (headerEndMarker.every((byte, j) => bytes[i + j] === byte)) {
      headerEnd = i + headerEndMarker.length;
      break;
    }
  }
  if (headerEnd < 0) throw new Error('PLY import: missing end_header');
  while (headerEnd < bytes.length && (bytes[headerEnd] === 10 || bytes[headerEnd] === 13))
    headerEnd++;
  const header = new TextDecoder().decode(bytes.subarray(0, headerEnd));
  const format = /format\s+(\S+)/.exec(header)?.[1] ?? 'ascii';
  interface PlyElement {
    name: string;
    count: number;
    properties: Array<{ name: string; type: string; listCount?: string; listType?: string }>;
  }
  const elements: PlyElement[] = [];
  for (const line of header.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'element' && parts[1] && parts[2]) {
      elements.push({ name: parts[1], count: Number(parts[2]), properties: [] });
    } else if (parts[0] === 'property' && elements.length > 0) {
      const element = elements[elements.length - 1];
      if (!element) continue;
      if (parts[1] === 'list' && parts[2] && parts[3] && parts[4]) {
        element.properties.push({
          name: parts[4],
          type: 'list',
          listCount: parts[2],
          listType: parts[3],
        });
      } else if (parts[1] && parts[2]) {
        element.properties.push({ name: parts[2], type: parts[1] });
      }
    }
  }
  const vertexElement = elements.find((element) => element.name === 'vertex');
  const faceElement = elements.find((element) => element.name === 'face');
  if (!vertexElement || !faceElement) throw new Error('PLY import: needs vertex and face elements');
  const positions: number[] = [];
  const indices: number[] = [];
  const warnings: string[] = [];
  const hasColour = vertexElement.properties.some((property) => property.name === 'red');
  if (format === 'ascii') {
    const lines = new TextDecoder().decode(bytes.subarray(headerEnd)).trim().split(/\r?\n/);
    let cursor = 0;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++, cursor++) {
        const values = (lines[cursor] ?? '').trim().split(/\s+/).map(Number);
        if (element === vertexElement) {
          const at = (name: string) => {
            const index = element.properties.findIndex((property) => property.name === name);
            return index >= 0 ? (values[index] ?? 0) : 0;
          };
          positions.push(at('x'), at('y'), at('z'));
        } else if (element === faceElement) {
          const count = values[0] ?? 0;
          const corners = values.slice(1, 1 + count);
          for (let fan = 1; fan + 1 < corners.length; fan++) {
            indices.push(corners[0] ?? 0, corners[fan] ?? 0, corners[fan + 1] ?? 0);
          }
        }
      }
    }
  } else {
    const littleEndian = format.includes('little');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = headerEnd;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++) {
        const values = new Map<string, number>();
        let list: number[] = [];
        for (const property of element.properties) {
          if (property.type === 'list') {
            const countType = PLY_TYPES[property.listCount ?? 'uchar'];
            const itemType = PLY_TYPES[property.listType ?? 'int'];
            if (!countType || !itemType) throw new Error('PLY import: unknown list type');
            const count = countType.read(view, offset, littleEndian);
            offset += countType.size;
            list = [];
            for (let i = 0; i < count; i++) {
              list.push(itemType.read(view, offset, littleEndian));
              offset += itemType.size;
            }
          } else {
            const type = PLY_TYPES[property.type];
            if (!type) throw new Error(`PLY import: unknown property type ${property.type}`);
            values.set(property.name, type.read(view, offset, littleEndian));
            offset += type.size;
          }
        }
        if (element === vertexElement) {
          positions.push(values.get('x') ?? 0, values.get('y') ?? 0, values.get('z') ?? 0);
        } else if (element === faceElement) {
          for (let fan = 1; fan + 1 < list.length; fan++) {
            indices.push(list[0] ?? 0, list[fan] ?? 0, list[fan + 1] ?? 0);
          }
        }
      }
    }
  }
  if (indices.length === 0) throw new Error('PLY import: no faces found');
  if (hasColour)
    warnings.push('Vertex colours read; body colour uses the first material colour slot.');
  return capMesh({
    positions,
    indices,
    bodies: [{ name: 'PLY scan body', triangleStart: 0, triangleCount: indices.length / 3 }],
    warnings,
  });
}

export function xmlAttribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`${name}\\s*=\\s*"([^"]*)"`).exec(tag);
  return match?.[1];
}

export function parse3mfTransform(raw: string | undefined): number[] | null {
  if (!raw) return null;
  const values = raw.trim().split(/\s+/).map(Number);
  return values.length === 12 && values.every(Number.isFinite) ? values : null;
}

export function apply3mfTransform(
  point: [number, number, number],
  matrix: number[] | null,
): [number, number, number] {
  if (!matrix) return point;
  const [x, y, z] = point;
  return [
    (matrix[0] ?? 1) * x + (matrix[3] ?? 0) * y + (matrix[6] ?? 0) * z + (matrix[9] ?? 0),
    (matrix[1] ?? 0) * x + (matrix[4] ?? 1) * y + (matrix[7] ?? 0) * z + (matrix[10] ?? 0),
    (matrix[2] ?? 0) * x + (matrix[5] ?? 0) * y + (matrix[8] ?? 1) * z + (matrix[11] ?? 0),
  ];
}

export function compose3mfTransform(
  outer: number[] | null,
  inner: number[] | null,
): number[] | null {
  if (!outer) return inner;
  if (!inner) return outer;
  const basis = (column: number): [number, number, number] => [
    inner[column * 3] ?? 0,
    inner[column * 3 + 1] ?? 0,
    inner[column * 3 + 2] ?? 0,
  ];
  const columns = [0, 1, 2].map((column) => apply3mfTransform(basis(column), outer));
  const origin = apply3mfTransform([inner[9] ?? 0, inner[10] ?? 0, inner[11] ?? 0], outer);
  const flat: number[] = [];
  for (const column of columns) {
    const base = apply3mfTransform([0, 0, 0], outer);
    flat.push(column[0] - base[0], column[1] - base[1], column[2] - base[2]);
  }
  return [...flat, origin[0], origin[1], origin[2]];
}

/** Parse the 3D/3dmodel.model XML (server unzips the .3mf package). */
export function parse3mfModel(xml: string): CadImportedMesh {
  const unitRaw = /<model[^>]*\bunit\s*=\s*"([^"]*)"/.exec(xml)?.[1];
  const declaredUnit = (['mm', 'cm', 'm', 'in', 'ft'] as const).find(
    (unit) =>
      unit === unitRaw ||
      (unit === 'mm' && unitRaw === 'millimeter') ||
      (unit === 'cm' && unitRaw === 'centimeter') ||
      (unit === 'm' && unitRaw === 'meter') ||
      (unit === 'in' && unitRaw === 'inch') ||
      (unit === 'ft' && unitRaw === 'foot'),
  );
  const materials = new Map<string, Array<{ name: string; color: string }>>();
  for (const group of xml.matchAll(
    /<basematerials[^>]*\bid\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/basematerials>/g,
  )) {
    const entries: Array<{ name: string; color: string }> = [];
    for (const base of (group[2] ?? '').matchAll(/<base\b[^>]*>/g)) {
      entries.push({
        name: xmlAttribute(base[0], 'name') ?? 'Material',
        color: (xmlAttribute(base[0], 'displaycolor') ?? '#cccccc').slice(0, 7),
      });
    }
    if (group[1]) materials.set(group[1], entries);
  }
  interface Object3mf {
    id: string;
    name: string;
    pid?: string;
    pindex?: number;
    vertices: number[];
    triangles: Array<{ corners: [number, number, number]; pid?: string; p1?: number }>;
    components: Array<{ objectId: string; transform: number[] | null }>;
  }
  const objects = new Map<string, Object3mf>();
  for (const match of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    const id = xmlAttribute(attrs, 'id') ?? '';
    const vertices: number[] = [];
    for (const vertex of body.matchAll(/<vertex\b[^>]*>/g)) {
      vertices.push(
        Number(xmlAttribute(vertex[0], 'x') ?? 0),
        Number(xmlAttribute(vertex[0], 'y') ?? 0),
        Number(xmlAttribute(vertex[0], 'z') ?? 0),
      );
    }
    const triangles: Object3mf['triangles'] = [];
    for (const triangle of body.matchAll(/<triangle\b[^>]*>/g)) {
      const p1 = xmlAttribute(triangle[0], 'p1');
      triangles.push({
        corners: [
          Number(xmlAttribute(triangle[0], 'v1') ?? 0),
          Number(xmlAttribute(triangle[0], 'v2') ?? 0),
          Number(xmlAttribute(triangle[0], 'v3') ?? 0),
        ],
        ...(xmlAttribute(triangle[0], 'pid') ? { pid: xmlAttribute(triangle[0], 'pid') } : {}),
        ...(p1 !== undefined ? { p1: Number(p1) } : {}),
      });
    }
    const components: Object3mf['components'] = [];
    for (const component of body.matchAll(/<component\b[^>]*>/g)) {
      components.push({
        objectId: xmlAttribute(component[0], 'objectid') ?? '',
        transform: parse3mfTransform(xmlAttribute(component[0], 'transform')),
      });
    }
    const pindex = xmlAttribute(attrs, 'pindex');
    objects.set(id, {
      id,
      name: xmlAttribute(attrs, 'name') ?? `Object ${id}`,
      ...(xmlAttribute(attrs, 'pid') ? { pid: xmlAttribute(attrs, 'pid') } : {}),
      ...(pindex !== undefined ? { pindex: Number(pindex) } : {}),
      vertices,
      triangles,
      components,
    });
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const bodies: CadImportedBody[] = [];
  const warnings: string[] = [];
  const emit = (object: Object3mf, transform: number[] | null, depth: number) => {
    if (depth > 16) {
      warnings.push(`3MF component nesting too deep at ${object.name}; skipped.`);
      return;
    }
    if (object.triangles.length > 0) {
      const start = indices.length / 3;
      const base = positions.length / 3;
      for (let i = 0; i + 2 < object.vertices.length; i += 3) {
        const point = apply3mfTransform(
          [object.vertices[i] ?? 0, object.vertices[i + 1] ?? 0, object.vertices[i + 2] ?? 0],
          transform,
        );
        positions.push(point[0], point[1], point[2]);
      }
      let color: string | undefined;
      let material: string | undefined;
      const first = object.triangles[0];
      const pid = first?.pid ?? object.pid;
      const pindex = first?.p1 ?? object.pindex;
      if (pid && pindex !== undefined) {
        const entry = materials.get(pid)?.[pindex];
        if (entry) {
          color = entry.color;
          material = entry.name;
        }
      }
      for (const triangle of object.triangles) {
        indices.push(
          base + triangle.corners[0],
          base + triangle.corners[1],
          base + triangle.corners[2],
        );
      }
      bodies.push({
        name: object.name,
        ...(color ? { color } : {}),
        ...(material ? { material } : {}),
        triangleStart: start,
        triangleCount: object.triangles.length,
      });
    }
    for (const component of object.components) {
      const child = objects.get(component.objectId);
      if (child) emit(child, compose3mfTransform(transform, component.transform), depth + 1);
    }
  };
  const buildItems = [...xml.matchAll(/<item\b[^>]*>/g)];
  if (buildItems.length > 0) {
    for (const item of buildItems) {
      const object = objects.get(xmlAttribute(item[0], 'objectid') ?? '');
      if (object) emit(object, parse3mfTransform(xmlAttribute(item[0], 'transform')), 0);
    }
  } else {
    for (const object of objects.values()) {
      if (object.triangles.length > 0) emit(object, null, 0);
    }
  }
  if (indices.length === 0) throw new Error('3MF import: no triangles found');
  return capMesh({
    positions,
    indices,
    bodies,
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings,
  });
}

export interface CadImportedSketch {
  layers: Array<{ name: string; entities: CadSketchEntity[] }>;
  declaredUnit?: CadImportUnit;
  warnings: string[];
}

export const MAX_SKETCH_ENTITIES = 20_000;

export function capSketch(sketch: CadImportedSketch): CadImportedSketch {
  let total = 0;
  for (const layer of sketch.layers) {
    const room = Math.max(0, MAX_SKETCH_ENTITIES - total);
    if (layer.entities.length > room) {
      sketch.warnings.push(
        `Sketch truncated to ${MAX_SKETCH_ENTITIES} entities; split the drawing to import the rest.`,
      );
      layer.entities = layer.entities.slice(0, room);
    }
    total += layer.entities.length;
  }
  sketch.layers = sketch.layers.filter((layer) => layer.entities.length > 0);
  if (total === 0) throw new Error('Sketch import: no geometry found');
  return sketch;
}

export const DXF_INSUNITS: Record<number, CadImportUnit> = {
  1: 'in',
  2: 'ft',
  4: 'mm',
  5: 'cm',
  6: 'm',
};

/** DXF ASCII: ENTITIES section, layers preserved, $INSUNITS read. */
export function parseDxf(text: string): CadImportedSketch {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number((lines[i] ?? '').trim());
    if (Number.isFinite(code)) pairs.push([code, (lines[i + 1] ?? '').trim()]);
  }
  const layers = new Map<string, CadSketchEntity[]>();
  const warnings: string[] = [];
  let declaredUnit: CadImportUnit | undefined;
  const add = (layer: string, entity: CadSketchEntity) => {
    const list = layers.get(layer) ?? [];
    list.push(entity);
    layers.set(layer, list);
  };
  let index = 0;
  const readEntity = (): { type: string; groups: Map<number, string[]> } | null => {
    while (index < pairs.length && pairs[index]?.[0] !== 0) index++;
    if (index >= pairs.length) return null;
    const type = pairs[index]?.[1] ?? '';
    index++;
    const groups = new Map<number, string[]>();
    while (index < pairs.length && pairs[index]?.[0] !== 0) {
      const pair = pairs[index];
      if (pair) {
        const list = groups.get(pair[0]) ?? [];
        list.push(pair[1]);
        groups.set(pair[0], list);
      }
      index++;
    }
    return { type, groups };
  };
  // Header variables first ($INSUNITS), then entities in file order.
  for (let i = 0; i + 1 < pairs.length; i++) {
    if (pairs[i]?.[1] === '$INSUNITS') {
      const value = Number(pairs[i + 1]?.[1]);
      declaredUnit = DXF_INSUNITS[value];
    }
  }
  const num = (groups: Map<number, string[]>, code: number, occurrence = 0) =>
    Number(groups.get(code)?.[occurrence] ?? Number.NaN);
  let polyline: { layer: string; points: Array<[number, number]>; closed: boolean } | null = null;
  const flushPolyline = () => {
    if (!polyline) return;
    const { layer, points, closed } = polyline;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a && b) add(layer, { type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    polyline = null;
  };
  let entity = readEntity();
  while (entity) {
    const { type, groups } = entity;
    const layer = groups.get(8)?.[0] ?? '0';
    if (type === 'LINE') {
      add(layer, {
        type: 'line',
        x1: num(groups, 10),
        y1: num(groups, 20),
        x2: num(groups, 11),
        y2: num(groups, 21),
      });
    } else if (type === 'CIRCLE') {
      add(layer, { type: 'circle', cx: num(groups, 10), cy: num(groups, 20), r: num(groups, 40) });
    } else if (type === 'ARC') {
      const cx = num(groups, 10);
      const cy = num(groups, 20);
      const r = num(groups, 40);
      const start = (num(groups, 50) * Math.PI) / 180;
      const end = (num(groups, 51) * Math.PI) / 180;
      const mid = start + ((end - start + Math.PI * 2) % (Math.PI * 2)) / 2;
      add(layer, {
        type: 'arc',
        x1: cx + r * Math.cos(start),
        y1: cy + r * Math.sin(start),
        xm: cx + r * Math.cos(mid),
        ym: cy + r * Math.sin(mid),
        x2: cx + r * Math.cos(end),
        y2: cy + r * Math.sin(end),
      });
    } else if (type === 'LWPOLYLINE') {
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      polyline = { layer, points, closed: (num(groups, 70) & 1) === 1 };
      flushPolyline();
    } else if (type === 'POLYLINE') {
      polyline = { layer, points: [], closed: (num(groups, 70) & 1) === 1 };
    } else if (type === 'VERTEX' && polyline) {
      polyline.points.push([num(groups, 10), num(groups, 20)]);
    } else if (type === 'SEQEND') {
      flushPolyline();
    } else if (type === 'ELLIPSE' || type === 'SPLINE') {
      // Flatten control/fit points to a polyline; stated, not hidden.
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      if (type === 'ELLIPSE' && points.length >= 1) {
        const centre = points[0] ?? [0, 0];
        const major = points[1] ?? [num(groups, 40) || 10, 0];
        const ratio = num(groups, 40) || 1;
        const radius = Math.hypot(major[0], major[1]);
        const angle = Math.atan2(major[1], major[0]);
        const flattened: Array<[number, number]> = [];
        for (let i = 0; i <= 36; i++) {
          const t = (i / 36) * Math.PI * 2;
          const localX = radius * Math.cos(t);
          const localY = radius * ratio * Math.sin(t);
          flattened.push([
            centre[0] + localX * Math.cos(angle) - localY * Math.sin(angle),
            centre[1] + localX * Math.sin(angle) + localY * Math.cos(angle),
          ]);
        }
        polyline = { layer, points: flattened, closed: true };
        flushPolyline();
      } else if (points.length >= 2) {
        polyline = { layer, points, closed: false };
        flushPolyline();
        warnings.push('SPLINE flattened through its control points.');
      }
    }
    entity = readEntity();
  }
  flushPolyline();
  const sketch: CadImportedSketch = {
    layers: [...layers.entries()].map(([name, entities]) => ({
      name,
      entities: entities.filter((entry) =>
        Object.values(entry).every((value) => typeof value !== 'number' || Number.isFinite(value)),
      ),
    })),
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings,
  };
  return capSketch(sketch);
}

export type SvgMatrix = [number, number, number, number, number, number];

export function svgMultiply(a: SvgMatrix, b: SvgMatrix): SvgMatrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

export function svgTransform(raw: string | undefined): SvgMatrix {
  let matrix: SvgMatrix = [1, 0, 0, 1, 0, 0];
  if (!raw) return matrix;
  for (const match of raw.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const args = (match[2] ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    const [a = 0, b = 0, c = 0] = args;
    let step: SvgMatrix = [1, 0, 0, 1, 0, 0];
    if (match[1] === 'translate') step = [1, 0, 0, 1, a, b];
    else if (match[1] === 'scale') step = [a, 0, 0, args.length > 1 ? b : a, 0, 0];
    else if (match[1] === 'rotate') {
      const radians = (a * Math.PI) / 180;
      const rotation: SvgMatrix = [
        Math.cos(radians),
        Math.sin(radians),
        -Math.sin(radians),
        Math.cos(radians),
        0,
        0,
      ];
      step =
        args.length >= 3
          ? svgMultiply(svgMultiply([1, 0, 0, 1, b, c], rotation), [1, 0, 0, 1, -b, -c])
          : rotation;
    } else if (match[1] === 'matrix' && args.length === 6) {
      step = args as SvgMatrix;
    }
    matrix = svgMultiply(matrix, step);
  }
  return matrix;
}

export function svgPoint(matrix: SvgMatrix, x: number, y: number): [number, number] {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}
