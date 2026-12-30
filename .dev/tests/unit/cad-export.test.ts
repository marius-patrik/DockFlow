import { describe, expect, test } from 'bun:test';
import { evaluateAssembly } from '../../../packages/client/src/lib/cad/evaluate-assembly';
import {
  arcCentre,
  bodiesTo3mfModel,
  bodiesToGltf,
  bodiesToObj,
  bodiesToPly,
  bodiesToStlAscii,
  bodiesToStlBinary,
  bodiesToUsda,
  bomRows,
  bomToCsv,
  CAD_EXPORT_FORMATS,
  type CadExportBody,
  cadExportFormat,
  camToolListCsv,
  exportBodyAppearance,
  exportUnitScale,
  hexToRgb01,
  parametersTableCsv,
  safeExportFilename,
  sketchesToDxf,
  subdivideMeshToMaxEdge,
} from '../../../packages/client/src/lib/cad/export';
import {
  analyseMesh,
  healMesh,
  parseObj,
  parseStl,
} from '../../../packages/client/src/lib/cad/import';
import { type CadDesign, defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

/** Unit cube 10 mm, outward winding, 12 triangles. */
function cubeBody(overrides: Partial<CadExportBody> = {}): CadExportBody {
  const s = 10;
  const corners: Array<[number, number, number]> = [
    [0, 0, 0],
    [s, 0, 0],
    [s, s, 0],
    [0, s, 0],
    [0, 0, s],
    [s, 0, s],
    [s, s, s],
    [0, s, s],
  ];
  const faces = [
    [0, 2, 1],
    [0, 3, 2], // bottom
    [4, 5, 6],
    [4, 6, 7], // top
    [0, 1, 5],
    [0, 5, 4], // front
    [2, 3, 7],
    [2, 7, 6], // back
    [1, 2, 6],
    [1, 6, 5], // right
    [3, 0, 4],
    [3, 4, 7], // left
  ];
  return {
    id: '__root__',
    definitionId: '__root__',
    name: 'Root body',
    color: '#3366cc',
    roughness: 0.4,
    metalness: 0.1,
    opacity: 1,
    materialId: null,
    materialName: null,
    positions: corners.flat(),
    indices: faces.flat(),
    mass: {
      volume: 1000,
      area: 600,
      centroid: [5, 5, 5],
      inertia: [0, 0, 0],
      bbox: { min: [0, 0, 0], max: [10, 10, 10] },
    },
    ...overrides,
  };
}

describe('cad export catalogue', () => {
  test('working formats and honest status formats', () => {
    const working = CAD_EXPORT_FORMATS.filter((format) => format.kind !== 'status');
    expect(working.map((format) => format.id)).toContain('step');
    expect(working.map((format) => format.id)).toContain('3mf');
    for (const format of CAD_EXPORT_FORMATS.filter((entry) => entry.kind === 'status')) {
      expect(format.statusNote).toBeTruthy();
      expect(format.mesh).toBe(false);
    }
    expect(cadExportFormat('sat')?.kind).toBe('status');
    expect(cadExportFormat('nope')).toBeNull();
  });

  test('units and filenames', () => {
    expect(exportUnitScale('mm')).toBe(1);
    expect(exportUnitScale('cm')).toBeCloseTo(0.1);
    expect(exportUnitScale('in')).toBeCloseTo(1 / 25.4);
    expect(safeExportFilename('Bracket / rev B', 'step')).toBe('Bracket_rev_B.step');
    expect(safeExportFilename('čep', 'stl')).toBe('cep.stl');
    expect(safeExportFilename('///', 'obj')).toBe('cad-export.obj');
    expect(hexToRgb01('#ff8000')).toEqual([1, 128 / 255, 0]);
    expect(hexToRgb01('junk')).toEqual([0.8, 0.8, 0.8]);
  });
});

describe('mesh writers', () => {
  test('binary STL round-trips through the import parser', () => {
    const bytes = bodiesToStlBinary([cubeBody()]);
    expect(bytes.length).toBe(84 + 12 * 50);
    const parsed = parseStl(bytes);
    const healed = healMesh(parsed.positions, parsed.indices, 0.001);
    const analysis = analyseMesh(healed.positions, healed.indices);
    expect(analysis.triangles).toBe(12);
    expect(Math.abs(analysis.volumeMm3)).toBeCloseTo(1000, 3);
    expect(analysis.watertight).toBe(true);
  });

  test('ASCII STL and unit scaling', () => {
    const ascii = bodiesToStlAscii([cubeBody()], 'cm', 'cube');
    expect(ascii).toStartWith('solid cube');
    expect(ascii).toContain('facet normal');
    expect(ascii.trimEnd()).toEndWith('endsolid cube');
    const parsed = parseStl(new TextEncoder().encode(ascii));
    expect(Math.abs(analyseMesh(parsed.positions, parsed.indices).volumeMm3)).toBeCloseTo(1, 3);
  });

  test('max-edge subdivision bounds every edge', () => {
    const body = cubeBody();
    const refined = subdivideMeshToMaxEdge(body.positions, body.indices, 4);
    expect(refined.capped).toBe(false);
    expect(refined.indices.length).toBeGreaterThan(body.indices.length);
    for (let i = 0; i < refined.indices.length; i += 3) {
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const) {
        const ia = refined.indices[i + a]! * 3;
        const ib = refined.indices[i + b]! * 3;
        const length = Math.hypot(
          refined.positions[ia]! - refined.positions[ib]!,
          refined.positions[ia + 1]! - refined.positions[ib + 1]!,
          refined.positions[ia + 2]! - refined.positions[ib + 2]!,
        );
        expect(length).toBeLessThanOrEqual(4 + 1e-9);
      }
    }
    expect(subdivideMeshToMaxEdge(body.positions, body.indices, 0).indices).toBe(body.indices);
  });

  test('OBJ + MTL carries objects, materials, normals', () => {
    const { obj, mtl } = bodiesToObj(
      [
        cubeBody(),
        cubeBody({ id: 'a', name: 'Plate A', materialName: 'Aluminium 6061', color: '#c0c4cc' }),
      ],
      'mm',
      'model.mtl',
    );
    expect(obj).toContain('mtllib model.mtl');
    expect(obj).toContain('o Root_body');
    expect(obj).toContain('o Plate_A');
    expect(mtl).toContain('newmtl Aluminium_6061');
    const parsed = parseObj(obj);
    expect(parsed.bodies.length).toBe(2);
    expect(Math.abs(analyseMesh(parsed.positions, parsed.indices).volumeMm3)).toBeCloseTo(2000, 3);
  });

  test('3MF model XML has basematerials, objects, build items', () => {
    const xml = bodiesTo3mfModel([cubeBody({ materialName: 'Steel' })], 'mm');
    expect(xml).toContain('unit="millimeter"');
    expect(xml).toContain('<base name="Steel" displaycolor="#3366CCFF"/>');
    expect(xml).toContain('<object id="2" name="Root body" type="model">');
    expect(xml).toContain('pid="1" p1="0"');
    expect(xml).toContain('<item objectid="2"/>');
    expect(bodiesTo3mfModel([cubeBody()], 'in')).toContain('unit="inch"');
  });

  test('glTF is Y-up with PBR materials and embedded buffer', () => {
    const gltf = JSON.parse(bodiesToGltf([cubeBody({ materialName: 'Steel' })]));
    expect(gltf.asset.version).toBe('2.0');
    expect(gltf.nodes[0].name).toBe('Root body');
    expect(gltf.materials[0].pbrMetallicRoughness.roughnessFactor).toBe(0.4);
    const positionAccessor = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
    // CAD (0..10, 0..10, 0..10) Z-up -> glTF (x, z, -y): y 0..10, z -10..0.
    expect(positionAccessor.min).toEqual([0, 0, -10]);
    expect(positionAccessor.max).toEqual([10, 10, 0]);
    expect(gltf.buffers[0].uri).toStartWith('data:application/octet-stream;base64,');
  });

  test('USDA and PLY', () => {
    const usda = bodiesToUsda([cubeBody({ name: 'Plate A' })]);
    expect(usda).toStartWith('#usda 1.0');
    expect(usda).toContain('metersPerUnit = 0.001');
    expect(usda).toContain('upAxis = "Z"');
    expect(usda).toContain('def Mesh "Plate_A"');
    expect(usda).toContain('primvars:displayColor');
    const ply = bodiesToPly([cubeBody()]);
    expect(ply).toContain('element vertex 8');
    expect(ply).toContain('element face 12');
    expect(ply).toContain('51 102 204'); // #3366cc vertex colour
  });
});

describe('sketch DXF', () => {
  test('layers, units, line/circle/arc entities', () => {
    const { dxf, entities, layers } = sketchesToDxf(
      [
        {
          id: 's1',
          kind: 'sketch',
          name: 'Profile sketch',
          plane: 'XY',
          entities: [
            { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 },
            { type: 'circle', cx: 5, cy: 5, r: 2 },
            { type: 'arc', x1: 10, y1: 0, xm: 7.07, ym: 7.07, x2: 0, y2: 10 },
          ],
        },
      ],
      'mm',
    );
    expect(entities).toBe(3);
    expect(layers).toEqual(['Profile_sketch']);
    expect(dxf).toContain('$INSUNITS');
    expect(dxf).toContain('ARC');
    const arc = arcCentre({ type: 'arc', x1: 10, y1: 0, xm: 7.07, ym: 7.07, x2: 0, y2: 10 });
    expect(arc?.cx).toBeCloseTo(0, 1);
    expect(arc?.r).toBeCloseTo(10, 1);
    expect(arc?.startDeg).toBeCloseTo(0, 1);
    expect(arc?.endDeg).toBeCloseTo(90, 1);
    expect(arcCentre({ type: 'arc', x1: 0, y1: 0, xm: 1, ym: 0, x2: 2, y2: 0 })).toBeNull();
  });
});

describe('BOM + parameters + tools', () => {
  const design: CadDesign = {
    ...defaultCadDesign(),
    bodyMaterialId: 'aluminium-6061',
    parameters: [{ name: 'wall', value: 3, unit: 'mm', comment: 'shell, outer' }],
    features: [
      {
        id: 'box1',
        kind: 'primitive',
        name: 'Block',
        shape: 'box',
        size: [10, 10, 10],
        origin: [0, 0, 5],
        operation: 'new',
      },
      { id: 'fillet1', kind: 'fillet', name: 'Edge fillet', radius: 1.5, edges: 'vertical' },
    ],
    componentDefinitions: [{ id: 'plate', name: 'Plate', features: [] }],
    components: [
      {
        id: 'a',
        name: 'Plate A',
        definitionId: 'plate',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'b',
        name: 'Plate B',
        definitionId: 'plate',
        transform: { translation: [20, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'ghost',
        name: 'Ghost',
        definitionId: 'plate',
        phantom: true,
        transform: { translation: [40, 0, 0], rotation: [0, 0, 0] },
      },
    ],
  };

  test('BOM aggregates quantity, material, mass; phantom excluded', () => {
    const bodies = [
      cubeBody({ materialId: 'aluminium-6061', materialName: 'Aluminium 6061' }),
      cubeBody({
        id: 'a',
        definitionId: 'plate',
        name: 'Plate A',
        materialId: 'aluminium-6061',
        materialName: 'Aluminium 6061',
      }),
      cubeBody({
        id: 'b',
        definitionId: 'plate',
        name: 'Plate B',
        materialId: 'aluminium-6061',
        materialName: 'Aluminium 6061',
      }),
    ];
    const rows = bomRows(design, evaluateAssembly(design), bodies);
    expect(rows.length).toBe(2);
    expect(rows[1]!.name).toBe('Plate');
    expect(rows[1]!.quantity).toBe(2);
    // 1000 mm3 aluminium (2.70 g/cm3) = 2.7 g each.
    expect(rows[1]!.massEachGrams).toBeCloseTo(2.7, 6);
    expect(rows[1]!.massTotalGrams).toBeCloseTo(5.4, 6);
    const csv = bomToCsv(rows);
    expect(csv).toContain('item,part_number,name,quantity,material');
    expect(csv).toContain('Plate,2,Aluminium 6061');
  });

  test('parameters table includes design + model parameters, quoted', () => {
    const csv = parametersTableCsv(design);
    expect(csv).toContain('scope,name,value,unit,expression,comment,feature,field');
    expect(csv).toContain('design,wall,3,mm,,"shell, outer",,');
    expect(csv).toContain('model,Edge fillet.radius,1.5');
  });

  test('tool list CSV and body appearance resolution', () => {
    const csv = camToolListCsv([
      {
        id: 't1',
        name: 'Flat 6mm',
        kind: 'flat-endmill',
        diameterMm: 6,
        flutes: 2,
        fluteLengthMm: 15,
        overallLengthMm: 50,
        material: 'carbide',
        holderDiameterMm: 20,
        holderLengthMm: 40,
        stickOutMm: 25,
        toolNumber: 1,
      },
    ]);
    expect(csv).toContain('1,Flat 6mm,flat-endmill,6,,2');
    const appearance = exportBodyAppearance(design, '__root__');
    expect(appearance.color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
