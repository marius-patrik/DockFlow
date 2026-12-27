/**
 * Mechanical/documentation interchange (slice 16, §10): DXF graphics
 * import with unit scaling + layer mapping and DXF board export with
 * units/origin, STEP AP214 board export + STEP outline/enclosure import,
 * IDF 3.0 (.emn/.emp) export + import, schematic/board SVG documentation
 * export, and raster image import scaled to millimetres. Pure functions
 * over the board/schematic models; importers return conversion reports.
 */
import { type Board, emptyBoard, LAYER_COLOURS, padPosition } from './board';
import { type ConversionReport, newReport } from './import-export';
import type { OutputFile } from './manufacturing';
import { plotLayerDxf } from './manufacturing-plots';
import { newUuid, placedPins, type Schematic, symbolDefFor } from './schematic';
import { boardOutline, componentHeight } from './view3d';

const f3 = (value: number) => Number(value.toFixed(3)).toString();
const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/* ------------------------------------------------------------------ */
/* DXF import                                                          */
/* ------------------------------------------------------------------ */
const DXF_UNIT_MM: Record<number, number> = {
  1: 25.4, // inch
  2: 304.8, // feet
  4: 1, // mm
  5: 10, // cm
  6: 1000, // m
  8: 0.0254, // mil
  9: 0.001, // micron
};
export interface DxfImportOptions {
  /** Target KiCad layer for every entity (default: map DXF layer names). */
  layer?: string | undefined;
  /** Extra scale factor on top of unit conversion. */
  scale?: number | undefined;
  origin?: [number, number] | undefined;
}
const dxfLayerMap = (name: string): string => {
  const upper = name.toUpperCase();
  if (upper.includes('EDGE') || upper.includes('OUTLINE') || upper.includes('BOARD'))
    return 'Edge.Cuts';
  if (upper.includes('SILK') && upper.includes('B')) return 'B.SilkS';
  if (upper.includes('SILK')) return 'F.SilkS';
  if (upper.includes('MASK')) return upper.includes('B') ? 'B.Mask' : 'F.Mask';
  if (upper.includes('COURTYARD') || upper.includes('CRTYD')) return 'F.CrtYd';
  if (upper.includes('FAB')) return 'F.Fab';
  if (upper === '0') return 'Dwgs.User';
  return 'Dwgs.User';
};

/** Parse DXF (ASCII) entities into board graphics with unit scaling. */
export function importDxf(
  text: string,
  options: DxfImportOptions = {},
): { board: Board; report: ConversionReport } {
  const report = newReport('DXF graphics');
  const lines = text.split(/\r?\n/);
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push([(lines[i] as string).trim(), (lines[i + 1] as string).trim()]);
  }
  let unitMm = 1;
  for (let i = 0; i < pairs.length - 1; i += 1) {
    if (pairs[i]?.[1] === '$INSUNITS') {
      // value follows in a later group-70 pair
      for (let j = i + 1; j < Math.min(i + 4, pairs.length); j += 1) {
        if (pairs[j]?.[0] === '70') {
          unitMm = DXF_UNIT_MM[Number(pairs[j]?.[1])] ?? 1;
          break;
        }
      }
    }
  }
  const scale = unitMm * (options.scale ?? 1);
  const [ox, oy] = options.origin ?? [0, 0];
  const px = (x: number): number => ox + x * scale;
  const py = (y: number): number => oy - y * scale; // DXF Y-up → board Y-down
  const board = emptyBoard();
  let entity: { type: string; codes: Array<[string, string]> } | null = null;
  const flush = () => {
    if (!entity) return;
    const get = (code: string, occurrence = 0) =>
      entity?.codes.filter(([c]) => c === code)[occurrence]?.[1];
    const getNum = (code: string, occurrence = 0) => Number(get(code, occurrence)) || 0;
    const layer = options.layer ?? dxfLayerMap(get('8') ?? '0');
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      board.graphics.push({
        uuid: newUuid(),
        kind: 'line',
        layer,
        start: [px(x1), py(y1)],
        end: [px(x2), py(y2)],
        width: 0.1,
      });
    if (entity.type === 'LINE') {
      line(getNum('10'), getNum('20'), getNum('11'), getNum('21'));
    } else if (entity.type === 'CIRCLE' || entity.type === 'ARC') {
      const cx = getNum('10');
      const cy = getNum('20');
      const r = getNum('40');
      if (entity.type === 'CIRCLE') {
        board.graphics.push({
          uuid: newUuid(),
          kind: 'circle',
          layer,
          start: [px(cx), py(cy)],
          end: [px(cx + r), py(cy)],
          width: 0.1,
        });
      } else {
        const startAngle = (getNum('50') * Math.PI) / 180;
        const endAngle = (getNum('51') * Math.PI) / 180;
        let sweep = endAngle - startAngle;
        if (sweep <= 0) sweep += Math.PI * 2;
        const steps = Math.max(4, Math.ceil((sweep / (Math.PI * 2)) * 64));
        for (let s = 0; s < steps; s += 1) {
          const a1 = startAngle + (sweep * s) / steps;
          const a2 = startAngle + (sweep * (s + 1)) / steps;
          line(
            cx + r * Math.cos(a1),
            cy + r * Math.sin(a1),
            cx + r * Math.cos(a2),
            cy + r * Math.sin(a2),
          );
        }
        report.approximated.push('ARC tessellated to line segments');
      }
    } else if (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') {
      const xs = entity.codes.filter(([c]) => c === '10').map(([, v]) => Number(v) || 0);
      const ys = entity.codes.filter(([c]) => c === '20').map(([, v]) => Number(v) || 0);
      const closed = (getNum('70') & 1) === 1;
      for (let s = 0; s + 1 < xs.length; s += 1) {
        line(xs[s] as number, ys[s] as number, xs[s + 1] as number, ys[s + 1] as number);
      }
      if (closed && xs.length > 2) {
        line(
          xs[xs.length - 1] as number,
          ys[ys.length - 1] as number,
          xs[0] as number,
          ys[0] as number,
        );
      }
    } else if (entity.type === 'TEXT' || entity.type === 'MTEXT') {
      const content = (get('1') ?? '').replace(/\\[A-Za-z][^;]*;/g, '');
      board.graphics.push({
        uuid: newUuid(),
        kind: 'text',
        layer,
        start: [px(getNum('10')), py(getNum('20'))],
        end: [px(getNum('10')), py(getNum('20'))],
        width: 0.15,
        text: content,
      });
    } else if (entity.type === 'SPLINE') {
      const xs = entity.codes.filter(([c]) => c === '10').map(([, v]) => Number(v) || 0);
      const ys = entity.codes.filter(([c]) => c === '20').map(([, v]) => Number(v) || 0);
      for (let s = 0; s + 1 < xs.length; s += 1) {
        line(xs[s] as number, ys[s] as number, xs[s + 1] as number, ys[s + 1] as number);
      }
      report.approximated.push('SPLINE control polygon imported as segments');
    } else if (entity.type !== 'VERTEX' && entity.type !== 'SEQEND') {
      report.dropped.push(`DXF entity ${entity.type}`);
    }
    entity = null;
  };
  let inEntities = false;
  for (let i = 0; i < pairs.length; i += 1) {
    const [code, value] = pairs[i] as [string, string];
    if (code === '2' && value === 'ENTITIES') inEntities = true;
    if (!inEntities) continue;
    if (code === '0') {
      flush();
      if (value === 'ENDSEC' || value === 'EOF') break;
      entity = { type: value, codes: [] };
    } else if (entity) {
      entity.codes.push([code, value]);
    }
  }
  flush();
  if (board.graphics.length === 0) throw new Error('No DXF entities imported');
  report.mapped.push(`${board.graphics.length} graphics`, `unit scale ${f3(scale)} mm/unit`);
  return { board, report };
}

/** DXF export of board layers with units + origin header. */
export function exportBoardDxf(
  board: Board,
  options: {
    layers?: string[] | undefined;
    units?: 'mm' | 'inch' | undefined;
    origin?: [number, number] | undefined;
  } = {},
): OutputFile[] {
  const layers = options.layers ?? ['Edge.Cuts', 'F.Cu', 'B.Cu', 'F.SilkS', 'B.SilkS'];
  const unitScale = options.units === 'inch' ? 1 / 25.4 : 1;
  const insunits = options.units === 'inch' ? 1 : 4;
  const [ox, oy] = options.origin ?? [0, 0];
  return layers.map((layer) => {
    const plotted = plotLayerDxf(board, layer, { scale: unitScale });
    // Shift coordinates by origin and add a HEADER with $INSUNITS.
    const shifted = plotted.content
      .split('\n')
      .map((line, index, all) => {
        const code = all[index - 1]?.trim();
        const value = Number(line);
        if (!Number.isFinite(value)) return line;
        if (code === '10' || code === '11') return f3(value - ox * unitScale);
        if (code === '20' || code === '21') return f3(value + oy * unitScale);
        return line;
      })
      .join('\n');
    const header = [
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$INSUNITS',
      '70',
      String(insunits),
      '0',
      'ENDSEC',
      '',
    ].join('\n');
    return { filename: plotted.filename, content: header + shifted };
  });
}

/* ------------------------------------------------------------------ */
/* STEP (AP214 faceted B-rep) export + outline import                  */
/* ------------------------------------------------------------------ */
interface Box3 {
  name: string;
  min: [number, number, number];
  max: [number, number, number];
}

/** STEP AP214 export: board substrate + component bodies as faceted solids. */
export function exportStep(board: Board, projectName = 'dockflow'): OutputFile {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const boxes: Box3[] = [
    {
      name: 'BOARD',
      min: [Math.min(...xs), -Math.max(...ys), -board.thickness],
      max: [Math.max(...xs), -Math.min(...ys), 0],
    },
  ];
  for (const fp of board.footprints) {
    const height = componentHeight(fp.libId);
    const w = Math.max(fp.courtyardWidth, 1);
    const h = Math.max(fp.courtyardHeight, 1);
    const top = fp.layer !== 'B.Cu';
    boxes.push({
      name: fp.reference.replace(/[^A-Za-z0-9_]/g, '_'),
      min: [fp.x - w / 2, -(fp.y + h / 2), top ? 0 : -board.thickness - height],
      max: [fp.x + w / 2, -(fp.y - h / 2), top ? height : -board.thickness],
    });
  }
  const entities: string[] = [];
  let id = 0;
  const next = () => {
    id += 1;
    return id;
  };
  const pointIds = new Map<string, number>();
  const point = (x: number, y: number, z: number): number => {
    const key = `${f3(x)},${f3(y)},${f3(z)}`;
    const existing = pointIds.get(key);
    if (existing) return existing;
    const pid = next();
    pointIds.set(key, pid);
    entities.push(`#${pid}=CARTESIAN_POINT('',(${f3(x)},${f3(y)},${f3(z)}));`);
    return pid;
  };
  const shellIds: number[] = [];
  for (const box of boxes) {
    const [x1, y1, z1] = box.min;
    const [x2, y2, z2] = box.max;
    const corners: Array<[number, number, number]> = [
      [x1, y1, z1],
      [x2, y1, z1],
      [x2, y2, z1],
      [x1, y2, z1],
      [x1, y1, z2],
      [x2, y1, z2],
      [x2, y2, z2],
      [x1, y2, z2],
    ];
    const faces = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    const faceIds: number[] = [];
    for (const face of faces) {
      const loopId = next();
      const pts = face.map((index) => {
        const corner = corners[index] as [number, number, number];
        return `#${point(corner[0], corner[1], corner[2])}`;
      });
      entities.push(`#${loopId}=POLY_LOOP('',(${pts.join(',')}));`);
      const boundId = next();
      entities.push(`#${boundId}=FACE_OUTER_BOUND('',#${loopId},.T.);`);
      const faceId = next();
      entities.push(`#${faceId}=FACE('',(#${boundId}));`);
      faceIds.push(faceId);
    }
    const shellId = next();
    entities.push(
      `#${shellId}=CLOSED_SHELL('${box.name}',(${faceIds.map((f) => `#${f}`).join(',')}));`,
    );
    shellIds.push(shellId);
  }
  const brepIds = shellIds.map((shellId, index) => {
    const brepId = next();
    entities.push(`#${brepId}=FACETED_BREP('${boxes[index]?.name ?? 'SOLID'}',#${shellId});`);
    return brepId;
  });
  const lengthUnit = next();
  entities.push(`#${lengthUnit}=SI_UNIT(.MILLI.,.METRE.);`);
  const angleUnit = next();
  entities.push(`#${angleUnit}=SI_UNIT($,.RADIAN.);`);
  const solidAngleUnit = next();
  entities.push(`#${solidAngleUnit}=SI_UNIT($,.STERADIAN.);`);
  const uncertainty = next();
  entities.push(
    `#${uncertainty}=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lengthUnit},'DISTANCE_ACCURACY_VALUE','Maximum Tolerance');`,
  );
  const context = next();
  entities.push(
    `#${context}=GEOMETRIC_REPRESENTATION_CONTEXT(3);`,
    `#${context + 1000}=GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty}));`,
  );
  const representation = next();
  entities.push(
    `#${representation}=ADVANCED_BREP_SHAPE_REPRESENTATION('${projectName}',(${brepIds
      .map((b) => `#${b}`)
      .join(',')}),#${context});`,
  );
  const product = next();
  entities.push(`#${product}=PRODUCT('${projectName}','${projectName}','',());`);
  const content = [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Dockflow PCB STEP export'),'2;1');`,
    `FILE_NAME('${projectName}.step','2026-12-27T00:00:00',('Dockflow'),('Dockflow'),'Dockflow','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...entities,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
  return { filename: `${projectName}.step`, content };
}

/**
 * STEP import: extract the XY profile of the largest solid as a board
 * outline (Edge.Cuts) — enclosure/reference-model workflow. Curved
 * surfaces are approximated by their Cartesian point hull per Z level.
 */
export function importStepOutline(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('STEP outline/enclosure');
  if (!text.includes('ISO-10303-21')) throw new Error('Not a STEP file (missing ISO-10303-21)');
  const unitScale = /SI_UNIT\(\.MILLI\.,\.METRE\.\)/.test(text)
    ? 1
    : /SI_UNIT\(\$,\.METRE\.\)/.test(text)
      ? 1000
      : /CONVERSION_BASED_UNIT\('INCH'/.test(text)
        ? 25.4
        : 1;
  const points: Array<[number, number, number]> = [];
  for (const match of text.matchAll(
    /CARTESIAN_POINT\('[^']*',\((-?[\d.Ee+-]+),(-?[\d.Ee+-]+),(-?[\d.Ee+-]+)\)\)/g,
  )) {
    points.push([
      Number(match[1]) * unitScale,
      Number(match[2]) * unitScale,
      Number(match[3]) * unitScale,
    ]);
  }
  if (points.length < 3) throw new Error('STEP file has no Cartesian points to profile');
  // Profile = points at the most common Z (the board/enclosure face).
  const zCounts = new Map<number, number>();
  for (const point of points) {
    const z = Math.round(point[2] * 100) / 100;
    zCounts.set(z, (zCounts.get(z) ?? 0) + 1);
  }
  const profileZ = [...zCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const profile = points
    .filter((point) => Math.abs(point[2] - profileZ) < 0.01)
    .map((point) => [point[0], -point[1]] as [number, number]);
  const unique = [...new Map(profile.map((p) => [`${f3(p[0])},${f3(p[1])}`, p])).values()];
  // Order around centroid (convex-ish ordering; concave profiles approximated).
  const cx = unique.reduce((sum, p) => sum + p[0], 0) / unique.length;
  const cy = unique.reduce((sum, p) => sum + p[1], 0) / unique.length;
  unique.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const board = emptyBoard();
  for (let i = 0; i < unique.length; i += 1) {
    const start = unique[i] as [number, number];
    const end = unique[(i + 1) % unique.length] as [number, number];
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer: 'Edge.Cuts',
      start,
      end,
      width: 0.1,
    });
  }
  const zs = points.map((p) => p[2]);
  board.thickness = Math.max(0.1, Math.max(...zs) - Math.min(...zs)) || 1.6;
  report.mapped.push(
    `${unique.length}-point outline at Z=${f3(profileZ)}mm`,
    `thickness ${f3(board.thickness)}mm`,
  );
  report.approximated.push('profile ordered around centroid; curved faces hull-approximated');
  return { board, report };
}

/* ------------------------------------------------------------------ */
/* IDF 3.0 (.emn board / .emp library)                                 */
/* ------------------------------------------------------------------ */
export function exportIdf(board: Board, projectName = 'dockflow'): OutputFile[] {
  const outline = boardOutline(board);
  const emn = [
    '.HEADER',
    `BOARD_FILE 3.0 "Dockflow" 2026/12/27.1`,
    `"${projectName}" MM`,
    '.END_HEADER',
    '.BOARD_OUTLINE',
    f3(board.thickness),
    ...outline.map(
      (p, index) => `0 ${f3(p[0])} ${f3(-p[1])} ${index === outline.length - 1 ? 0 : 0}`,
    ),
    '.END_BOARD_OUTLINE',
    '.PLACEMENT',
    ...board.footprints.flatMap((fp) => [
      `"${fp.libId}" "${fp.reference}" "${fp.value}"`,
      `${f3(fp.x)} ${f3(-fp.y)} ${f3(componentHeight(fp.libId))} ${fp.layer === 'B.Cu' ? 'BOTTOM' : 'TOP'} ${f3(fp.angle)} PLACED`,
    ]),
    '.END_PLACEMENT',
    '',
  ].join('\n');
  const packages = new Map<string, (typeof board.footprints)[number]>();
  for (const fp of board.footprints) if (!packages.has(fp.libId)) packages.set(fp.libId, fp);
  const emp = [
    '.HEADER',
    `LIBRARY_FILE 3.0 "Dockflow" 2026/12/27.1`,
    `"${projectName}" MM`,
    '.END_HEADER',
    '.ELECTRICAL',
    ...[...packages.values()].flatMap((fp) => {
      const w = Math.max(fp.courtyardWidth, 1) / 2;
      const h = Math.max(fp.courtyardHeight, 1) / 2;
      return [
        `"${fp.libId}" "${fp.value}" MM ${f3(componentHeight(fp.libId))}`,
        `0 ${f3(-w)} ${f3(-h)} 0`,
        `0 ${f3(w)} ${f3(-h)} 0`,
        `0 ${f3(w)} ${f3(h)} 0`,
        `0 ${f3(-w)} ${f3(h)} 0`,
        `0 ${f3(-w)} ${f3(-h)} 0`,
      ];
    }),
    '.END_ELECTRICAL',
    '',
  ].join('\n');
  return [
    { filename: `${projectName}.emn`, content: emn },
    { filename: `${projectName}.emp`, content: emp },
  ];
}

export function importIdf(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('IDF board (.emn)');
  if (!text.includes('.BOARD_OUTLINE')) throw new Error('Not an IDF board file');
  const unitScale = /" INCH| INCH\b/.test(text.split('\n')[2] ?? '') ? 25.4 : 1;
  const board = emptyBoard();
  let section = '';
  const outlinePoints: Array<[number, number]> = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    if (line.startsWith('.')) {
      section = line;
      continue;
    }
    if (section === '.BOARD_OUTLINE' && line) {
      const fields = line.split(/\s+/).map(Number);
      if (fields.length === 1 && Number.isFinite(fields[0])) {
        board.thickness = (fields[0] as number) * unitScale;
      } else if (fields.length >= 3) {
        outlinePoints.push([(fields[1] as number) * unitScale, -(fields[2] as number) * unitScale]);
      }
    } else if (section === '.PLACEMENT' && line.startsWith('"')) {
      const names = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1] as string);
      const next = (lines[i + 1] ?? '').trim().split(/\s+/);
      i += 1;
      board.footprints.push({
        uuid: newUuid(),
        libId: names[0] ?? 'IDF:PART',
        reference: names[1] ?? '?',
        value: names[2] ?? '',
        x: (Number(next[0]) || 0) * unitScale,
        y: -(Number(next[1]) || 0) * unitScale,
        angle: Number(next[4]) || 0,
        layer: next[3] === 'BOTTOM' ? 'B.Cu' : 'F.Cu',
        courtyardWidth: 5,
        courtyardHeight: 5,
        pads: [],
      });
    }
  }
  const deduped = outlinePoints.filter(
    (point, index) =>
      index === 0 ||
      point[0] !== outlinePoints[index - 1]?.[0] ||
      point[1] !== outlinePoints[index - 1]?.[1],
  );
  for (let i = 0; i + 1 < deduped.length; i += 1) {
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer: 'Edge.Cuts',
      start: deduped[i] as [number, number],
      end: deduped[i + 1] as [number, number],
      width: 0.1,
    });
  }
  report.mapped.push(
    `${deduped.length}-point board outline`,
    `${board.footprints.length} placements`,
  );
  report.approximated.push('component bodies are placement markers (pads come from the library)');
  return { board, report };
}

/* ------------------------------------------------------------------ */
/* SVG documentation export                                            */
/* ------------------------------------------------------------------ */
export function exportSchematicSvg(schematic: Schematic): OutputFile {
  const items: string[] = [];
  const allPoints: Array<[number, number]> = [];
  for (const wire of schematic.wires) {
    allPoints.push(...wire.points);
    items.push(
      `<polyline points="${wire.points.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="none" stroke="#008000" stroke-width="0.25"/>`,
    );
  }
  for (const placed of schematic.symbols) {
    const def = symbolDefFor(schematic, placed.libId);
    allPoints.push([placed.x - 8, placed.y - 8], [placed.x + 8, placed.y + 8]);
    if (def) {
      for (const graphic of def.graphics) {
        if (graphic.type === 'rectangle') {
          items.push(
            `<rect x="${f3(placed.x + Math.min(graphic.x1, graphic.x2))}" y="${f3(placed.y - Math.max(graphic.y1, graphic.y2))}" width="${f3(Math.abs(graphic.x2 - graphic.x1))}" height="${f3(Math.abs(graphic.y2 - graphic.y1))}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        } else if (graphic.type === 'line') {
          items.push(
            `<polyline points="${graphic.points.map((p) => `${f3(placed.x + p[0])},${f3(placed.y - p[1])}`).join(' ')}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        } else if (graphic.type === 'circle') {
          items.push(
            `<circle cx="${f3(placed.x + graphic.x)}" cy="${f3(placed.y - graphic.y)}" r="${f3(graphic.radius)}" fill="none" stroke="#840000" stroke-width="0.25"/>`,
          );
        }
      }
      for (const pin of placedPins(schematic, placed)) {
        items.push(`<circle cx="${f3(pin.x)}" cy="${f3(pin.y)}" r="0.4" fill="#840000"/>`);
      }
    }
    items.push(
      `<text x="${f3(placed.x + 3)}" y="${f3(placed.y - 2)}" font-size="2.5" fill="#0000c8">${esc(placed.reference)}</text>`,
      `<text x="${f3(placed.x + 3)}" y="${f3(placed.y + 1.5)}" font-size="2.5" fill="#008484">${esc(placed.value)}</text>`,
    );
  }
  for (const label of schematic.labels) {
    allPoints.push([label.x, label.y]);
    items.push(
      `<text x="${f3(label.x)}" y="${f3(label.y - 0.5)}" font-size="2.5" fill="#000000">${esc(label.text)}</text>`,
    );
  }
  for (const junction of schematic.junctions) {
    items.push(`<circle cx="${f3(junction.x)}" cy="${f3(junction.y)}" r="0.6" fill="#008000"/>`);
  }
  const xs = allPoints.map((p) => p[0]);
  const ys = allPoints.map((p) => p[1]);
  const minX = Math.min(0, ...xs) - 5;
  const minY = Math.min(0, ...ys) - 5;
  const width = Math.max(...xs, 100) - minX + 5;
  const height = Math.max(...ys, 80) - minY + 5;
  return {
    filename: 'schematic.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(minX)} ${f3(minY)} ${f3(width)} ${f3(height)}" width="${f3(width)}mm" height="${f3(height)}mm">\n<title>Schematic</title>\n<rect x="${f3(minX)}" y="${f3(minY)}" width="${f3(width)}" height="${f3(height)}" fill="#ffffff"/>\n${items.join('\n')}\n</svg>\n`,
  };
}

export function exportBoardSvg(board: Board): OutputFile {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs) - 2;
  const minY = Math.min(...ys) - 2;
  const width = Math.max(...xs) - minX + 2;
  const height = Math.max(...ys) - minY + 2;
  const items: string[] = [
    `<polygon points="${outline.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="#123524" stroke="${LAYER_COLOURS['Edge.Cuts']}" stroke-width="0.2"/>`,
  ];
  for (const zone of board.zones) {
    items.push(
      `<polygon points="${zone.polygon.map((p) => `${f3(p[0])},${f3(p[1])}`).join(' ')}" fill="${LAYER_COLOURS[zone.layer] ?? '#888'}" fill-opacity="0.35"/>`,
    );
  }
  for (const track of board.tracks) {
    items.push(
      `<line x1="${f3(track.start[0])}" y1="${f3(track.start[1])}" x2="${f3(track.end[0])}" y2="${f3(track.end[1])}" stroke="${LAYER_COLOURS[track.layer] ?? '#888'}" stroke-width="${f3(track.width)}" stroke-linecap="round"/>`,
    );
  }
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const [x, y] = padPosition(fp, pad);
      items.push(
        pad.shape === 'circle'
          ? `<circle cx="${f3(x)}" cy="${f3(y)}" r="${f3(pad.width / 2)}" fill="#c8a028"/>`
          : `<rect x="${f3(x - pad.width / 2)}" y="${f3(y - pad.height / 2)}" width="${f3(pad.width)}" height="${f3(pad.height)}" fill="#c8a028"/>`,
      );
      if (pad.drill) {
        items.push(`<circle cx="${f3(x)}" cy="${f3(y)}" r="${f3(pad.drill / 2)}" fill="#000"/>`);
      }
    }
    items.push(
      `<text x="${f3(fp.x)}" y="${f3(fp.y - fp.courtyardHeight / 2 - 0.5)}" font-size="1.5" text-anchor="middle" fill="#ffffff">${esc(fp.reference)}</text>`,
    );
  }
  for (const via of board.vias) {
    items.push(
      `<circle cx="${f3(via.x)}" cy="${f3(via.y)}" r="${f3(via.size / 2)}" fill="#c8a028"/><circle cx="${f3(via.x)}" cy="${f3(via.y)}" r="${f3(via.drill / 2)}" fill="#000"/>`,
    );
  }
  for (const graphic of board.graphics.filter((g) => g.layer.endsWith('SilkS'))) {
    if (graphic.kind === 'text') {
      items.push(
        `<text x="${f3(graphic.start[0])}" y="${f3(graphic.start[1])}" font-size="1.5" fill="#fff">${esc(graphic.text ?? '')}</text>`,
      );
    } else if (graphic.kind === 'line') {
      items.push(
        `<line x1="${f3(graphic.start[0])}" y1="${f3(graphic.start[1])}" x2="${f3(graphic.end[0])}" y2="${f3(graphic.end[1])}" stroke="#fff" stroke-width="${f3(graphic.width)}"/>`,
      );
    }
  }
  return {
    filename: 'board.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(minX)} ${f3(minY)} ${f3(width)} ${f3(height)}" width="${f3(width)}mm" height="${f3(height)}mm">\n<title>Board</title>\n${items.join('\n')}\n</svg>\n`,
  };
}

/* ------------------------------------------------------------------ */
/* Raster image import (scaled graphic)                                */
/* ------------------------------------------------------------------ */
export interface ImageImport {
  format: 'png' | 'jpeg' | 'gif' | 'bmp';
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  graphics: Board['graphics'];
  report: ConversionReport;
}

/** Read image dimensions from the header and scale to a board graphic. */
export function importImageGraphic(
  bytes: Uint8Array,
  options: {
    widthMm?: number | undefined;
    dpi?: number | undefined;
    layer?: string | undefined;
    x?: number | undefined;
    y?: number | undefined;
  } = {},
): ImageImport {
  const report = newReport('image graphic');
  let format: ImageImport['format'] | null = null;
  let widthPx = 0;
  let heightPx = 0;
  const u32be = (offset: number) =>
    ((bytes[offset] as number) << 24) |
    ((bytes[offset + 1] as number) << 16) |
    ((bytes[offset + 2] as number) << 8) |
    (bytes[offset + 3] as number);
  const u16le = (offset: number) =>
    (bytes[offset] as number) | ((bytes[offset + 1] as number) << 8);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    format = 'png';
    widthPx = u32be(16);
    heightPx = u32be(20);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'jpeg';
    for (let i = 2; i + 9 < bytes.length; i += 1) {
      if (bytes[i] === 0xff && (bytes[i + 1] === 0xc0 || bytes[i + 1] === 0xc2)) {
        heightPx = ((bytes[i + 5] as number) << 8) | (bytes[i + 6] as number);
        widthPx = ((bytes[i + 7] as number) << 8) | (bytes[i + 8] as number);
        break;
      }
    }
  } else if (bytes[0] === 0x47 && bytes[1] === 0x49) {
    format = 'gif';
    widthPx = u16le(6);
    heightPx = u16le(8);
  } else if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    format = 'bmp';
    widthPx = u16le(18) | (u16le(20) << 16);
    heightPx = Math.abs(u16le(22) | (u16le(24) << 16));
  }
  if (!format || widthPx <= 0 || heightPx <= 0) {
    throw new Error('Unsupported image (expected PNG/JPEG/GIF/BMP with readable header)');
  }
  const dpi = options.dpi ?? 300;
  const widthMm = options.widthMm ?? (widthPx / dpi) * 25.4;
  const heightMm = widthMm * (heightPx / widthPx);
  const x = options.x ?? 10;
  const y = options.y ?? 10;
  const layer = options.layer ?? 'F.SilkS';
  const graphics: Board['graphics'] = [
    {
      uuid: newUuid(),
      kind: 'rect',
      layer,
      start: [x, y],
      end: [x + widthMm, y + heightMm],
      width: 0.1,
    },
    {
      uuid: newUuid(),
      kind: 'text',
      layer,
      start: [x, y - 1],
      end: [x, y - 1],
      width: 0.15,
      text: `${format.toUpperCase()} ${widthPx}x${heightPx}px @ ${dpi}dpi`,
    },
  ];
  report.mapped.push(
    `${format} ${widthPx}x${heightPx}px → ${f3(widthMm)}x${f3(heightMm)}mm on ${layer}`,
  );
  report.approximated.push('image placed as scaled outline + caption graphic');
  return { format, widthPx, heightPx, widthMm, heightMm, graphics, report };
}
