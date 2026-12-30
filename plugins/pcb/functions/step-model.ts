/**
 * STEP (ISO 10303-21, AP203/AP214 subset) model parser + faceted export
 * (PCB slice 41, .agents/notes/plans/kicad-view3d-models.md). Parses polygonal
 * face bounds (POLY_LOOP, EDGE_LOOP) into triangulated ModelMeshes,
 * server-side; curved-surface faces without a polygonal bound are
 * reported in diagnostics, never silently dropped. Corrupt input yields
 * diagnostics + no meshes so the scene keeps its placeholder box.
 */
import { type ModelMesh, type ParsedModel, triangulatePolygon, type Vec3 } from './model-mesh';

type StepValue =
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'enum'; value: string }
  | { kind: 'ref'; value: number }
  | { kind: 'list'; value: StepValue[] }
  | { kind: 'typed'; type: string; value: StepValue[] }
  | { kind: 'null' };

interface StepEntity {
  id: number;
  type: string;
  args: StepValue[];
}

const MAX_ENTITIES = 2_000_000;

function parseEntities(text: string, diagnostics: string[]): Map<number, StepEntity[]> {
  const entities = new Map<number, StepEntity[]>();
  const dataStart = text.indexOf('DATA;');
  const body = dataStart >= 0 ? text.slice(dataStart + 5) : text;
  let i = 0;
  const n = body.length;
  const skipWs = () => {
    while (i < n && /\s/.test(body[i]!)) i += 1;
  };
  const parseValue = (): StepValue => {
    skipWs();
    const ch = body[i];
    if (ch === "'") {
      i += 1;
      let value = '';
      while (i < n) {
        if (body[i] === "'") {
          if (body[i + 1] === "'") {
            value += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        value += body[i];
        i += 1;
      }
      return { kind: 'string', value };
    }
    if (ch === '#') {
      i += 1;
      let digits = '';
      while (i < n && /[0-9]/.test(body[i]!)) digits += body[i++];
      return { kind: 'ref', value: Number(digits) };
    }
    if (ch === '(') {
      i += 1;
      const items: StepValue[] = [];
      for (;;) {
        skipWs();
        if (body[i] === ')') {
          i += 1;
          break;
        }
        items.push(parseValue());
        skipWs();
        if (body[i] === ',') i += 1;
      }
      return { kind: 'list', value: items };
    }
    if (ch === '$' || ch === '*') {
      i += 1;
      return { kind: 'null' };
    }
    if (ch === '.') {
      let value = '';
      i += 1;
      while (i < n && body[i] !== '.') value += body[i++];
      i += 1;
      return { kind: 'enum', value };
    }
    let token = '';
    while (i < n && /[A-Za-z0-9_+\-.]/.test(body[i]!)) token += body[i++];
    skipWs();
    if (body[i] === '(' && /[A-Za-z_]/.test(token[0] ?? '')) {
      const list = parseValue();
      return {
        kind: 'typed',
        type: token.toUpperCase(),
        value: list.kind === 'list' ? list.value : [list],
      };
    }
    const num = Number(token);
    if (token !== '' && Number.isFinite(num)) return { kind: 'number', value: num };
    return { kind: 'string', value: token };
  };
  while (i < n && entities.size < MAX_ENTITIES) {
    const hash = body.indexOf('#', i);
    if (hash < 0) break;
    i = hash + 1;
    let digits = '';
    while (i < n && /[0-9]/.test(body[i]!)) digits += body[i++];
    skipWs();
    if (!digits || body[i] !== '=') continue;
    i += 1;
    skipWs();
    const id = Number(digits);
    const list: StepEntity[] = [];
    if (body[i] === '(') {
      // Complex entity instance: (TYPE_A(...)TYPE_B(...))
      i += 1;
      for (;;) {
        skipWs();
        if (body[i] === ')' || i >= n) {
          i += 1;
          break;
        }
        const value = parseValue();
        if (value.kind === 'typed') list.push({ id, type: value.type, args: value.value });
      }
    } else {
      const value = parseValue();
      if (value.kind === 'typed') list.push({ id, type: value.type, args: value.value });
    }
    if (list.length) entities.set(id, list);
    const semi = body.indexOf(';', i);
    i = semi >= 0 ? semi + 1 : n;
  }
  if (entities.size >= MAX_ENTITIES) diagnostics.push('STEP entity cap reached; model truncated');
  return entities;
}

const refsOf = (value: StepValue | undefined): number[] => {
  if (!value) return [];
  if (value.kind === 'ref') return [value.value];
  if (value.kind === 'list') return value.value.flatMap(refsOf);
  if (value.kind === 'typed') return value.value.flatMap(refsOf);
  return [];
};

const numbersOf = (value: StepValue | undefined): number[] => {
  if (!value) return [];
  if (value.kind === 'number') return [value.value];
  if (value.kind === 'list') return value.value.flatMap(numbersOf);
  if (value.kind === 'typed') return value.value.flatMap(numbersOf);
  return [];
};

function unitScaleMm(entities: Map<number, StepEntity[]>): number {
  for (const list of entities.values())
    for (const entity of list) {
      if (entity.type === 'SI_UNIT') {
        const enums = entity.args.filter((a) => a.kind === 'enum').map((a) => a.value);
        if (enums.includes('METRE')) {
          if (enums.includes('MILLI')) return 1;
          if (enums.includes('CENTI')) return 10;
          return 1000;
        }
      }
      if (entity.type === 'CONVERSION_BASED_UNIT') {
        const name = entity.args.find((a) => a.kind === 'string')?.value.toUpperCase() ?? '';
        if (name.includes('INCH')) return 25.4;
        if (name.includes('FOOT')) return 304.8;
      }
    }
  return 1;
}

const rgbToHex = (r: number, g: number, b: number): string =>
  `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Parse a STEP model file into triangulated meshes (mm, z-up). */
export function parseStepModel(text: string): ParsedModel {
  const diagnostics: string[] = [];
  if (!text.includes('ISO-10303-21')) {
    diagnostics.push('not a STEP file (missing ISO-10303-21 header)');
    return { meshes: [], diagnostics };
  }
  const entities = parseEntities(text, diagnostics);
  const scale = unitScaleMm(entities);
  const first = (id: number, types: string[]): StepEntity | undefined =>
    entities.get(id)?.find((e) => types.includes(e.type));

  const pointCache = new Map<number, Vec3 | null>();
  const cartesianPoint = (id: number): Vec3 | null => {
    if (pointCache.has(id)) return pointCache.get(id)!;
    const entity = first(id, ['CARTESIAN_POINT']);
    const nums = entity ? numbersOf(entity.args[1]) : [];
    const point: Vec3 | null =
      nums.length >= 3
        ? [nums[0]! * scale, nums[1]! * scale, nums[2]! * scale]
        : nums.length === 2
          ? [nums[0]! * scale, nums[1]! * scale, 0]
          : null;
    pointCache.set(id, point);
    return point;
  };
  const vertexPoint = (id: number): Vec3 | null => {
    const direct = cartesianPoint(id);
    if (direct) return direct;
    const vertex = first(id, ['VERTEX_POINT']);
    const ref = vertex ? refsOf(vertex.args[1])[0] : undefined;
    return ref !== undefined ? cartesianPoint(ref) : null;
  };

  const loopPoints = (id: number): Vec3[] => {
    const poly = first(id, ['POLY_LOOP']);
    if (poly)
      return refsOf(poly.args[1])
        .map(vertexPoint)
        .filter((p): p is Vec3 => p !== null);
    const edgeLoop = first(id, ['EDGE_LOOP']);
    if (!edgeLoop) return [];
    const points: Vec3[] = [];
    for (const orientedId of refsOf(edgeLoop.args[1])) {
      const oriented = first(orientedId, ['ORIENTED_EDGE']);
      const edgeRef = oriented ? refsOf(oriented.args[3])[0] : undefined;
      const forward = oriented?.args[4]?.kind === 'enum' ? oriented.args[4].value !== 'F' : true;
      const edge = edgeRef !== undefined ? first(edgeRef, ['EDGE_CURVE']) : undefined;
      if (!edge) continue;
      const startRef = refsOf(edge.args[1])[0];
      const endRef = refsOf(edge.args[2])[0];
      const start = startRef !== undefined ? vertexPoint(startRef) : null;
      const end = endRef !== undefined ? vertexPoint(endRef) : null;
      const firstPoint = forward ? start : end;
      if (firstPoint) points.push(firstPoint);
    }
    return points;
  };

  // Colours: COLOUR_RGB reached through styled items; applied per shell
  // when the styled target resolves, else as a whole-model colour.
  const colourOf = (id: number): string | undefined => {
    const entity = first(id, ['COLOUR_RGB']);
    if (!entity) return undefined;
    const nums = entity.args.flatMap(numbersOf);
    return nums.length >= 3 ? rgbToHex(nums[0]!, nums[1]!, nums[2]!) : undefined;
  };
  const shellColours = new Map<number, string>();
  let modelColour: string | undefined;
  for (const list of entities.values())
    for (const entity of list) {
      if (entity.type !== 'STYLED_ITEM') continue;
      const colourRefs = refsOf(entity.args[1]);
      let colour: string | undefined;
      const visited = new Set<number>();
      const walk = (ref: number, depth: number) => {
        if (colour || depth > 12 || visited.has(ref)) return;
        visited.add(ref);
        colour = colourOf(ref);
        if (colour) return;
        for (const sub of entities.get(ref) ?? [])
          for (const child of refsOf({ kind: 'list', value: sub.args })) walk(child, depth + 1);
      };
      for (const ref of colourRefs) walk(ref, 0);
      if (!colour) continue;
      modelColour ??= colour;
      for (const target of refsOf(entity.args[2])) shellColours.set(target, colour);
    }

  let skippedFaces = 0;
  const faceMesh = (faceId: number, vertices: Vec3[], faces: ModelMesh['faces']): boolean => {
    const face = first(faceId, ['FACE', 'ADVANCED_FACE', 'FACE_SURFACE']);
    if (!face) return false;
    const bounds = refsOf(face.args[1]);
    let drew = false;
    for (const boundId of bounds) {
      const bound = first(boundId, ['FACE_OUTER_BOUND', 'FACE_BOUND']);
      const loopRef = bound ? refsOf(bound.args[1])[0] : boundId;
      if (loopRef === undefined) continue;
      const points = loopPoints(loopRef);
      if (points.length < 3) continue;
      const base = vertices.length;
      vertices.push(...points);
      faces.push(
        ...triangulatePolygon(
          vertices,
          points.map((_, index) => base + index),
        ),
      );
      drew = true;
    }
    if (!drew) skippedFaces += 1;
    return drew;
  };

  const meshes: ModelMesh[] = [];
  const shells: StepEntity[] = [];
  for (const list of entities.values())
    for (const entity of list)
      if (entity.type === 'CLOSED_SHELL' || entity.type === 'OPEN_SHELL') shells.push(entity);
  if (shells.length) {
    for (const shell of shells) {
      const vertices: Vec3[] = [];
      const faces: ModelMesh['faces'] = [];
      for (const faceId of refsOf(shell.args[1])) faceMesh(faceId, vertices, faces);
      if (!faces.length) continue;
      const name =
        shell.args[0]?.kind === 'string' && shell.args[0].value
          ? shell.args[0].value
          : `shell-${shell.id}`;
      const colour = shellColours.get(shell.id) ?? modelColour;
      meshes.push({ name, vertices, faces, ...(colour ? { colour } : {}) });
    }
  } else {
    // No shells: gather every face into one mesh.
    const vertices: Vec3[] = [];
    const faces: ModelMesh['faces'] = [];
    for (const list of entities.values())
      for (const entity of list)
        if (['FACE', 'ADVANCED_FACE', 'FACE_SURFACE'].includes(entity.type))
          faceMesh(entity.id, vertices, faces);
    if (faces.length)
      meshes.push({
        name: 'model',
        vertices,
        faces,
        ...(modelColour ? { colour: modelColour } : {}),
      });
  }
  if (skippedFaces)
    diagnostics.push(
      `${skippedFaces} STEP face(s) without a polygonal bound skipped (curved surface; OCCT tessellation pending)`,
    );
  if (!meshes.length) diagnostics.push('STEP file contained no tessellatable faces');
  return { meshes, diagnostics };
}

/**
 * Faceted AP214 export of named meshes (mm, z-up model space; written
 * with STEP y-up convention negated by the caller when placing boards).
 * Re-parsing with parseStepModel round-trips vertices and faces.
 */
export function exportStepMeshes(meshes: ModelMesh[], projectName = 'dockflow'): string {
  const entities: string[] = [];
  let id = 0;
  const next = () => {
    id += 1;
    return id;
  };
  const f = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);
  const shellIds: number[] = [];
  for (const mesh of meshes) {
    const pointIds = mesh.vertices.map((v) => {
      const pid = next();
      entities.push(`#${pid}=CARTESIAN_POINT('',(${f(v[0])},${f(v[1])},${f(v[2])}));`);
      return pid;
    });
    const faceIds: number[] = [];
    for (const face of mesh.faces) {
      const loopId = next();
      entities.push(`#${loopId}=POLY_LOOP('',(${face.map((i) => `#${pointIds[i]}`).join(',')}));`);
      const boundId = next();
      entities.push(`#${boundId}=FACE_OUTER_BOUND('',#${loopId},.T.);`);
      const faceId = next();
      entities.push(`#${faceId}=FACE('',(#${boundId}));`);
      faceIds.push(faceId);
    }
    const shellId = next();
    const safeName = mesh.name.replace(/[^A-Za-z0-9_ -]/g, '_');
    entities.push(
      `#${shellId}=CLOSED_SHELL('${safeName}',(${faceIds.map((x) => `#${x}`).join(',')}));`,
    );
    shellIds.push(shellId);
  }
  const brepIds = shellIds.map((shellId, index) => {
    const brepId = next();
    entities.push(
      `#${brepId}=FACETED_BREP('${meshes[index]?.name.replace(/[^A-Za-z0-9_ -]/g, '_') ?? 'SOLID'}',#${shellId});`,
    );
    return brepId;
  });
  const lengthUnit = next();
  entities.push(`#${lengthUnit}=SI_UNIT(.MILLI.,.METRE.);`);
  const uncertainty = next();
  entities.push(
    `#${uncertainty}=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lengthUnit},'DISTANCE_ACCURACY_VALUE','Maximum Tolerance');`,
  );
  const context = next();
  entities.push(`#${context}=GEOMETRIC_REPRESENTATION_CONTEXT(3);`);
  const representation = next();
  entities.push(
    `#${representation}=ADVANCED_BREP_SHAPE_REPRESENTATION('${projectName}',(${brepIds
      .map((b) => `#${b}`)
      .join(',')}),#${context});`,
  );
  const product = next();
  entities.push(`#${product}=PRODUCT('${projectName}','${projectName}','',());`);
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Dockflow PCB STEP export'),'2;1');`,
    `FILE_NAME('${projectName}.step','2026-12-28T00:00:00',('Dockflow'),('Dockflow'),'Dockflow','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...entities,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
}
