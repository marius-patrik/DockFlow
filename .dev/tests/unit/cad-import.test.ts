import { describe, expect, test } from 'bun:test';
import {
  analyseMesh,
  CAD_IMPORT_FORMATS,
  detectImportFormat,
  encodeMeshForFeature,
  healMesh,
  importUnitScale,
  parse3mfModel,
  parseDxf,
  parseObj,
  parsePly,
  parseStl,
  parseSvg,
  standardPartDesign,
  standardPartFeatures,
} from '../../../packages/client/src/lib/cad/import';

const cubeStlAscii = `solid cube
${[
  [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
  ],
  [
    [0, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
  ],
  [
    [0, 0, 10],
    [10, 10, 10],
    [10, 0, 10],
  ],
  [
    [0, 0, 10],
    [0, 10, 10],
    [10, 10, 10],
  ],
  [
    [0, 0, 0],
    [0, 0, 10],
    [10, 0, 10],
  ],
  [
    [0, 0, 0],
    [10, 0, 10],
    [10, 0, 0],
  ],
  [
    [0, 10, 0],
    [10, 10, 10],
    [0, 10, 10],
  ],
  [
    [0, 10, 0],
    [10, 10, 0],
    [10, 10, 10],
  ],
  [
    [0, 0, 0],
    [0, 10, 0],
    [0, 10, 10],
  ],
  [
    [0, 0, 0],
    [0, 10, 10],
    [0, 0, 10],
  ],
  [
    [10, 0, 0],
    [10, 0, 10],
    [10, 10, 10],
  ],
  [
    [10, 0, 0],
    [10, 10, 10],
    [10, 10, 0],
  ],
]
  .map(
    (triangle) =>
      ` facet normal 0 0 0\n  outer loop\n${triangle.map((p) => `   vertex ${p.join(' ')}`).join('\n')}\n  endloop\n endfacet`,
  )
  .join('\n')}
endsolid cube`;

describe('cad import catalogue + detection', () => {
  test('working formats and honest status formats', () => {
    const byId = new Map(CAD_IMPORT_FORMATS.map((format) => [format.id, format]));
    for (const id of ['step', 'iges', 'dxf', 'svg', 'stl', 'obj', 'ply', '3mf'] as const) {
      expect(byId.get(id)?.kind).not.toBe('status');
    }
    for (const id of [
      'sat',
      'parasolid',
      'fusion-archive',
      'native-cad',
      'dwg',
      'rhino',
      'sketchup',
    ] as const) {
      expect(byId.get(id)?.kind).toBe('status');
      expect(byId.get(id)?.statusNote).toBeTruthy();
    }
    // DWG is decided + wired, not a pending decoder decision.
    expect(byId.get('dwg')?.decoder).toContain('LibreDWG dwg2dxf');
    expect(byId.get('dwg')?.statusNote).toContain('tools/libredwg');
  });

  test('detection by magic and extension', () => {
    const enc = new TextEncoder();
    expect(detectImportFormat('part.step', enc.encode('ISO-10303-21;'))?.format.id).toBe('step');
    expect(detectImportFormat('scan.ply', enc.encode('ply\nformat ascii 1.0\n'))?.format.id).toBe(
      'ply',
    );
    expect(detectImportFormat('drawing.svg', enc.encode('<svg xmlns="x"></svg>'))?.format.id).toBe(
      'svg',
    );
    expect(detectImportFormat('mystery.xyz', enc.encode('hello'))).toBeNull();
    expect(detectImportFormat('part.sldprt', enc.encode('binary'))?.format.kind).toBe('status');
  });

  test('unit scales', () => {
    expect(importUnitScale('mm')).toBe(1);
    expect(importUnitScale('cm')).toBe(10);
    expect(importUnitScale('in')).toBe(25.4);
    expect(importUnitScale('ft')).toBe(304.8);
  });
});

describe('mesh parsers', () => {
  test('ASCII STL cube: volume, watertight after heal', () => {
    const mesh = parseStl(new TextEncoder().encode(cubeStlAscii), 'cube');
    expect(mesh.indices.length / 3).toBe(12);
    const healed = healMesh(mesh.positions, mesh.indices);
    const analysis = analyseMesh(healed.positions, healed.indices);
    expect(Math.abs(analysis.volumeMm3)).toBeCloseTo(1000, 6);
    expect(analysis.areaMm2).toBeCloseTo(600, 6);
    expect(analysis.watertight).toBe(true);
    expect(healed.report.weldedVertices).toBeGreaterThan(0);
  });

  test('binary STL', () => {
    const triangles = 1;
    const bytes = new Uint8Array(84 + triangles * 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, triangles, true);
    const points = [
      [0, 0, 0],
      [10, 0, 0],
      [0, 10, 0],
    ];
    points.forEach((point, corner) => {
      point.forEach((value, axis) => {
        view.setFloat32(84 + 12 + corner * 12 + axis * 4, value, true);
      });
    });
    const mesh = parseStl(bytes);
    expect(mesh.indices.length / 3).toBe(1);
    expect(analyseMesh(mesh.positions, mesh.indices).areaMm2).toBeCloseTo(50, 6);
  });

  test('OBJ groups, materials, quad fan, negative indices', () => {
    const mesh = parseObj(
      [
        'o Plate',
        'usemtl Steel',
        'v 0 0 0',
        'v 10 0 0',
        'v 10 10 0',
        'v 0 10 0',
        'f 1 2 3 4',
        'o Cap',
        'v 0 0 5',
        'v 10 0 5',
        'v 0 10 5',
        'f -3 -2 -1',
      ].join('\n'),
    );
    expect(mesh.indices.length / 3).toBe(3);
    expect(mesh.bodies.map((body) => body.name)).toEqual(['Plate', 'Cap']);
    expect(mesh.bodies[0]?.material).toBe('Steel');
  });

  test('PLY ascii and binary', () => {
    const ascii = [
      'ply',
      'format ascii 1.0',
      'element vertex 3',
      'property float x',
      'property float y',
      'property float z',
      'element face 1',
      'property list uchar int vertex_indices',
      'end_header',
      '0 0 0',
      '10 0 0',
      '0 10 0',
      '3 0 1 2',
    ].join('\n');
    const mesh = parsePly(new TextEncoder().encode(ascii));
    expect(analyseMesh(mesh.positions, mesh.indices).areaMm2).toBeCloseTo(50, 6);

    const header = ascii.replace('format ascii 1.0', 'format binary_little_endian 1.0');
    const headerBytes = new TextEncoder().encode(`${header.split('end_header')[0]}end_header\n`);
    const body = new Uint8Array(3 * 12 + 1 + 12);
    const view = new DataView(body.buffer);
    const vertices = [0, 0, 0, 10, 0, 0, 0, 10, 0];
    vertices.forEach((value, i) => {
      view.setFloat32(i * 4, value, true);
    });
    view.setUint8(36, 3);
    [0, 1, 2].forEach((value, i) => {
      view.setInt32(37 + i * 4, value, true);
    });
    const binary = new Uint8Array(headerBytes.length + body.length);
    binary.set(headerBytes);
    binary.set(body, headerBytes.length);
    expect(parsePly(binary).indices).toEqual([0, 1, 2]);
  });

  test('3MF components, build transform, material colour, unit', () => {
    const xml = `<?xml version="1.0"?>
<model unit="centimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
 <resources>
  <basematerials id="5"><base name="Red PLA" displaycolor="#FF0000FF"/></basematerials>
  <object id="1" name="Plate" pid="5" pindex="0"><mesh>
   <vertices>
    <vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/>
   </vertices>
   <triangles><triangle v1="0" v2="1" v3="2"/></triangles>
  </mesh></object>
  <object id="2" name="Assembly"><components>
   <component objectid="1" transform="1 0 0 0 1 0 0 0 1 2 3 4"/>
  </components></object>
 </resources>
 <build><item objectid="2"/></build>
</model>`;
    const mesh = parse3mfModel(xml);
    expect(mesh.declaredUnit).toBe('cm');
    expect(mesh.bodies[0]?.name).toBe('Plate');
    expect(mesh.bodies[0]?.color).toBe('#FF0000');
    expect(mesh.bodies[0]?.material).toBe('Red PLA');
    expect(mesh.positions.slice(0, 3)).toEqual([2, 3, 4]);
  });

  test('heal flips inward shells and drops degenerates', () => {
    const mesh = parseStl(new TextEncoder().encode(cubeStlAscii));
    // Normalise to a known-outward shell first, then invert it.
    const outward = healMesh(mesh.positions, mesh.indices);
    const flippedIndices = [...outward.indices];
    for (let i = 0; i < flippedIndices.length; i += 3) {
      const swap = flippedIndices[i + 1] ?? 0;
      flippedIndices[i + 1] = flippedIndices[i + 2] ?? 0;
      flippedIndices[i + 2] = swap;
    }
    const healed = healMesh(outward.positions, [...flippedIndices, 0, 0, 0]);
    expect(healed.report.flippedShells).toBe(true);
    expect(healed.report.droppedDegenerate).toBe(1);
    expect(analyseMesh(healed.positions, healed.indices).volumeMm3).toBeCloseTo(1000, 6);
  });

  test('encodeMeshForFeature round-trips sizes', () => {
    const encoded = encodeMeshForFeature([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]);
    expect(encoded.triangles).toBe(1);
    expect(encoded.truncated).toBe(false);
    expect(atob(encoded.indicesBase64).length).toBe(12);
  });
});

describe('sketch parsers', () => {
  test('DXF layers, entities, INSUNITS', () => {
    const dxf = [
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$INSUNITS',
      '70',
      '1',
      '0',
      'ENDSEC',
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LINE',
      '8',
      'Outline',
      '10',
      '0',
      '20',
      '0',
      '11',
      '10',
      '21',
      '0',
      '0',
      'CIRCLE',
      '8',
      'Holes',
      '10',
      '5',
      '20',
      '5',
      '40',
      '2',
      '0',
      'LWPOLYLINE',
      '8',
      'Outline',
      '70',
      '1',
      '90',
      '3',
      '10',
      '0',
      '20',
      '0',
      '10',
      '10',
      '20',
      '0',
      '10',
      '10',
      '20',
      '10',
      '0',
      'ARC',
      '8',
      'Holes',
      '10',
      '0',
      '20',
      '0',
      '40',
      '5',
      '50',
      '0',
      '51',
      '90',
      '0',
      'ENDSEC',
      '0',
      'EOF',
    ].join('\n');
    const sketch = parseDxf(dxf);
    expect(sketch.declaredUnit).toBe('in');
    const outline = sketch.layers.find((layer) => layer.name === 'Outline');
    const holes = sketch.layers.find((layer) => layer.name === 'Holes');
    expect(outline?.entities.length).toBe(4); // line + closed triangle
    expect(holes?.entities.map((entity) => entity.type)).toEqual(['circle', 'arc']);
  });

  test('SVG path, rect, circle, transforms, y-flip, width units', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" viewBox="0 0 100 50">
      <rect x="0" y="0" width="10" height="10"/>
      <circle cx="20" cy="20" r="5"/>
      <path d="M 0 0 L 10 0 C 12 2, 14 2, 16 0 Z"/>
      <g transform="translate(5 5)"><line x1="0" y1="0" x2="10" y2="0"/></g>
    </svg>`;
    const sketch = parseSvg(svg);
    expect(sketch.declaredUnit).toBe('mm');
    const entities = sketch.layers[0]?.entities ?? [];
    expect(entities.some((entity) => entity.type === 'circle')).toBe(true);
    expect(entities.length).toBeGreaterThan(20);
    // Rect corner (10,10) in SVG becomes y=-10 in CAD orientation.
    expect(
      entities.some((entity) => entity.type === 'line' && entity.x2 === 10 && entity.y2 === -10),
    ).toBe(true);
  });
});

describe('standard parts', () => {
  test('socket head cap screw is an editable feature program', () => {
    const { name, features } = standardPartFeatures('socket-head-cap-screw', 'M6', 20);
    expect(name).toContain('M6×20');
    expect(features.map((feature) => feature.kind)).toEqual([
      'primitive',
      'primitive',
      'sketch',
      'extrude',
    ]);
    const design = standardPartDesign('hex-nut', 'M8');
    expect(design.features.some((feature) => feature.kind === 'extrude')).toBe(true);
  });

  test('unknown part or size refused plainly', () => {
    expect(() => standardPartFeatures('widget', 'M6')).toThrow();
    expect(() => standardPartFeatures('hex-nut', 'M7')).toThrow();
  });
});
