import { apply3mfTransform } from './apply3mf-transform';
import { capMesh } from './cap-mesh';
import { compose3mfTransform } from './compose3mf-transform';
import type { CadImportedBody, CadImportedMesh } from './import-types';
import { parse3mfTransform } from './parse3mf-transform';
import { xmlAttribute } from './xml-attribute';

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
      const pid = xmlAttribute(triangle[0], 'pid');
      triangles.push({
        corners: [
          Number(xmlAttribute(triangle[0], 'v1') ?? 0),
          Number(xmlAttribute(triangle[0], 'v2') ?? 0),
          Number(xmlAttribute(triangle[0], 'v3') ?? 0),
        ],
        ...(pid ? { pid } : {}),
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
    const pid = xmlAttribute(attrs, 'pid');
    objects.set(id, {
      id,
      name: xmlAttribute(attrs, 'name') ?? `Object ${id}`,
      ...(pid ? { pid } : {}),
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
