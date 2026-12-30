import { describe, expect, test } from 'bun:test';
import { emptyBoard, type FootprintInstance } from '../../../packages/client/src/lib/kicad/board';
import { boxMesh } from '../../../packages/client/src/lib/kicad/box-mesh';
import { exportStepMeshes } from '../../../packages/client/src/lib/kicad/export-step-meshes';
import { meshBounds } from '../../../packages/client/src/lib/kicad/mesh-bounds';
import { parseStepModel } from '../../../packages/client/src/lib/kicad/parse-step-model';
import {
  buildBoardScene,
  crossProbeTarget,
  exportBoardStep,
  exportVrml,
  normalizePresentation,
} from '../../../packages/client/src/lib/kicad/view3d';
import { parseVrmlModel } from '../../../packages/client/src/lib/kicad/vrml-model';

const fp = (reference: string, x: number, y: number, layer = 'F.Cu'): FootprintInstance => ({
  uuid: `u-${reference}`,
  libId: 'Resistor_SMD:R_0805_2012Metric',
  reference,
  value: '10k',
  x,
  y,
  angle: 0,
  layer,
  courtyardWidth: 3,
  courtyardHeight: 2,
  pads: [
    {
      number: '1',
      type: 'smd',
      shape: 'rect',
      x: -1,
      y: 0,
      width: 1,
      height: 1.2,
      layers: ['F.Cu', 'F.Paste'],
      netId: 1,
    },
  ],
});

const board = () => {
  const b = emptyBoard();
  b.graphics.push({
    uuid: 'o',
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [50, 40],
    width: 0.1,
  });
  b.footprints.push(fp('R1', 10, 10), fp('U1', 30, 20, 'B.Cu'));
  return b;
};

describe('STEP model parser', () => {
  test('faceted export re-parses: names, faces, bounds round-trip', () => {
    const step = exportStepMeshes([boxMesh('R1', [0, 0, 0.4], [2, 1.25, 0.8])], 'demo');
    const parsed = parseStepModel(step);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.meshes).toHaveLength(1);
    expect(parsed.meshes[0]!.name).toBe('R1');
    expect(parsed.meshes[0]!.faces).toHaveLength(12);
    const bounds = meshBounds(parsed.meshes)!;
    expect(bounds.max[0]).toBeCloseTo(1);
    expect(bounds.max[2]).toBeCloseTo(0.8);
  });

  test('metre units scale to mm; inch conversion units scale', () => {
    const make = (unit: string) =>
      [
        'ISO-10303-21;',
        'DATA;',
        "#1=CARTESIAN_POINT('',(0,0,0));",
        "#2=CARTESIAN_POINT('',(0.01,0,0));",
        "#3=CARTESIAN_POINT('',(0,0.01,0.002));",
        "#4=POLY_LOOP('',(#1,#2,#3));",
        "#5=FACE_OUTER_BOUND('',#4,.T.);",
        "#6=FACE('',(#5));",
        "#7=CLOSED_SHELL('tri',(#6));",
        unit,
        'ENDSEC;',
        'END-ISO-10303-21;',
      ].join('\n');
    const metres = parseStepModel(make('#8=SI_UNIT($,.METRE.);'));
    expect(meshBounds(metres.meshes)!.max[0]).toBeCloseTo(10);
    expect(meshBounds(metres.meshes)!.max[2]).toBeCloseTo(2);
    const inches = parseStepModel(make("#8=CONVERSION_BASED_UNIT('INCH',$,#9);"));
    expect(meshBounds(inches.meshes)!.max[0]).toBeCloseTo(0.254);
  });

  test('EDGE_LOOP faces resolve through oriented edges', () => {
    const step = [
      'ISO-10303-21;',
      'DATA;',
      "#1=CARTESIAN_POINT('',(0,0,1));",
      "#2=CARTESIAN_POINT('',(4,0,1));",
      "#3=CARTESIAN_POINT('',(4,3,1));",
      "#4=CARTESIAN_POINT('',(0,3,1));",
      "#11=VERTEX_POINT('',#1);",
      "#12=VERTEX_POINT('',#2);",
      "#13=VERTEX_POINT('',#3);",
      "#14=VERTEX_POINT('',#4);",
      "#21=EDGE_CURVE('',#11,#12,$,.T.);",
      "#22=EDGE_CURVE('',#12,#13,$,.T.);",
      "#23=EDGE_CURVE('',#13,#14,$,.T.);",
      "#24=EDGE_CURVE('',#14,#11,$,.T.);",
      "#31=ORIENTED_EDGE('',*,*,#21,.T.);",
      "#32=ORIENTED_EDGE('',*,*,#22,.T.);",
      "#33=ORIENTED_EDGE('',*,*,#23,.T.);",
      "#34=ORIENTED_EDGE('',*,*,#24,.T.);",
      "#41=EDGE_LOOP('',(#31,#32,#33,#34));",
      "#42=FACE_OUTER_BOUND('',#41,.T.);",
      "#43=ADVANCED_FACE('',(#42),$ ,.T.);",
      "#44=CLOSED_SHELL('quad',(#43));",
      '#45=SI_UNIT(.MILLI.,.METRE.);',
      'ENDSEC;',
    ].join('\n');
    const parsed = parseStepModel(step);
    expect(parsed.meshes).toHaveLength(1);
    expect(parsed.meshes[0]!.faces).toHaveLength(2);
    expect(meshBounds(parsed.meshes)!.max).toEqual([4, 3, 1]);
  });

  test('corrupt / curved-only input yields diagnostics, no meshes', () => {
    expect(parseStepModel('hello').diagnostics[0]).toContain('not a STEP');
    const curved = parseStepModel(
      "ISO-10303-21;\nDATA;\n#1=ADVANCED_FACE('',(),#2,.T.);\n#3=CLOSED_SHELL('c',(#1));\nENDSEC;",
    );
    expect(curved.meshes).toEqual([]);
    expect(curved.diagnostics.join(' ')).toContain('no tessellatable');
  });

  test('COLOUR_RGB through styled item colours the shell', () => {
    const step = [
      'ISO-10303-21;',
      'DATA;',
      "#1=CARTESIAN_POINT('',(0,0,0));",
      "#2=CARTESIAN_POINT('',(1,0,0));",
      "#3=CARTESIAN_POINT('',(0,1,0));",
      "#4=POLY_LOOP('',(#1,#2,#3));",
      "#5=FACE_OUTER_BOUND('',#4,.T.);",
      "#6=FACE('',(#5));",
      "#7=CLOSED_SHELL('tri',(#6));",
      "#8=COLOUR_RGB('',1,0,0);",
      '#9=PRESENTATION_STYLE_ASSIGNMENT((#10));',
      '#10=SURFACE_STYLE_USAGE(.BOTH.,#11);',
      "#11=SURFACE_SIDE_STYLE('',(#12));",
      '#12=SURFACE_STYLE_FILL_AREA(#13);',
      "#13=FILL_AREA_STYLE('',(#14));",
      "#14=FILL_AREA_STYLE_COLOUR('',#8);",
      "#15=STYLED_ITEM('',(#9),#7);",
      'ENDSEC;',
    ].join('\n');
    expect(parseStepModel(step).meshes[0]!.colour).toBe('#ff0000');
  });
});

describe('VRML model parser', () => {
  const wrl = `#VRML V2.0 utf8
Transform { translation 10 0 5 children [
  Shape { appearance Appearance { material Material { diffuseColor 1 0 0 transparency 0.25 } }
    geometry IndexedFaceSet { coord Coordinate { point [ -1 0 -0.5, 1 0 -0.5, 1 2 -0.5, -1 2 -0.5 ] }
      coordIndex [ 0 1 2 3 -1 ] } }
  Shape { geometry Box { size 2 1 3 } }
] }`;

  test('transform, colour, transparency, y-up to z-up conversion', () => {
    const parsed = parseVrmlModel(wrl);
    expect(parsed.meshes).toHaveLength(2);
    const quad = parsed.meshes[0]!;
    expect(quad.colour).toBe('#ff0000');
    expect(quad.opacity).toBeCloseTo(0.75);
    expect(quad.faces).toHaveLength(2);
    const bounds = meshBounds([quad])!;
    // VRML x 10±1, height y 0..2 -> z, depth z -0.5+5 -> model y -4.5
    expect(bounds.min[0]).toBeCloseTo(9);
    expect(bounds.max[2]).toBeCloseTo(2);
    expect(bounds.min[1]).toBeCloseTo(-4.5);
    expect(parsed.meshes[1]!.faces).toHaveLength(12);
  });

  test('metre unit option scales; corrupt input diagnostics', () => {
    expect(meshBounds(parseVrmlModel(wrl, { unit: 'm' }).meshes)!.max[0]).toBeCloseTo(11000);
    const bad = parseVrmlModel('not vrml');
    expect(bad.meshes).toEqual([]);
    expect(bad.diagnostics.length).toBeGreaterThan(0);
  });

  test('sphere/cylinder/cone tessellate', () => {
    const parsed = parseVrmlModel(
      '#VRML V2.0 utf8\nShape { geometry Sphere { radius 2 } }\nShape { geometry Cylinder { radius 1 height 4 } }\nShape { geometry Cone { bottomRadius 1 height 3 } }',
    );
    expect(parsed.meshes).toHaveLength(3);
    expect(parsed.meshes.map((mesh) => mesh.faces.length)).toEqual([528, 96, 48]);
    expect(meshBounds([parsed.meshes[0]!])!.max[2]).toBeCloseTo(2);
  });
});

describe('view3d models + presentation (slice 41)', () => {
  test('model mesh replaces box, paste boxes emitted, enclosure overlay', () => {
    const scene = buildBoardScene(board(), {
      modelMeshes: { R1: [boxMesh('R1', [0, 0, 0.4], [2, 1.25, 0.8], '#111111')] },
      enclosure: { meshes: [boxMesh('case', [25, 20, 5], [60, 50, 10])], opacity: 0.3 },
    });
    const model = scene.boxes.find((b) => b.kind === 'model')!;
    expect(model.reference).toBe('R1');
    expect(model.center[0]).toBeCloseTo(10);
    expect(model.center[2]).toBeCloseTo(0.4);
    expect(scene.boxes.some((b) => b.kind === 'component' && b.reference === 'R1')).toBe(false);
    expect(scene.boxes.some((b) => b.kind === 'paste')).toBe(true);
    expect(
      buildBoardScene(board(), { showPaste: false }).boxes.some((b) => b.kind === 'paste'),
    ).toBe(false);
    const enclosure = scene.boxes.find((b) => b.kind === 'enclosure')!;
    expect(enclosure.opacity).toBe(0.3);
    expect(enclosure.mesh!.vertices.length).toBe(8);
  });

  test('bottom-side model mirrors below the board', () => {
    const scene = buildBoardScene(board(), {
      modelMeshes: { U1: [boxMesh('U1', [0, 0, 0.5], [4, 4, 1])] },
    });
    const model = scene.boxes.find((b) => b.kind === 'model')!;
    expect(model.center[2]).toBeCloseTo(-1.6 - 0.5);
  });

  test('cross-probe target maps reference to footprint + symbol', () => {
    const b = board();
    b.footprints[0]!.symbolPath = '/abc';
    expect(crossProbeTarget(b, 'R1')).toEqual({
      reference: 'R1',
      footprintUuid: 'u-R1',
      symbolPath: '/abc',
    });
    expect(crossProbeTarget(b, 'ZZ9')).toBeNull();
  });

  test('board STEP export filters components and round-trips', () => {
    const b = board();
    const all = parseStepModel(exportBoardStep(b));
    expect(all.meshes.map((m) => m.name).sort()).toEqual(['R1', 'U1', 'substrate']);
    const bare = parseStepModel(exportBoardStep(b, { includeComponents: false }));
    expect(bare.meshes).toHaveLength(1);
    const only = parseStepModel(exportBoardStep(b, { onlyReferences: ['R1'] }));
    expect(only.meshes.map((m) => m.name).sort()).toEqual(['R1', 'substrate']);
    const excluded = parseStepModel(exportBoardStep(b, { excludeReferences: ['R1', 'U1'] }));
    expect(excluded.meshes).toHaveLength(1);
    const withModel = parseStepModel(
      exportBoardStep(b, {
        modelMeshes: { R1: [boxMesh('R1', [0, 0, 0.4], [2, 1.25, 0.8])] },
      }),
    );
    const r1 = withModel.meshes.find((m) => m.name === 'R1')!;
    expect(meshBounds([r1])!.max[0]).toBeCloseTo(11);
  });

  test('VRML export is mm and re-parses with model meshes', () => {
    const wrl = exportVrml(board(), {
      modelMeshes: { R1: [boxMesh('R1', [0, 0, 0.4], [2, 1.25, 0.8])] },
    });
    expect(wrl).toContain('IndexedFaceSet');
    const parsed = parseVrmlModel(wrl);
    expect(parsed.meshes.length).toBe(7);
    expect(meshBounds(parsed.meshes)!.max[0]).toBeCloseTo(50);
  });

  test('presentation normalisation clamps junk', () => {
    const normalized = normalizePresentation({
      mode: 'fast',
      lightIntensity: 99,
      ambient: -1,
      background: 'red',
      backgroundGradient: null,
      axes: true,
    });
    expect(normalized.mode).toBe('fast');
    expect(normalized.lightIntensity).toBe(3);
    expect(normalized.ambient).toBe(0);
    expect(normalized.background).toBe('#101014');
    expect(normalized.backgroundGradient).toBeNull();
    expect(normalized.axes).toBe(true);
    expect(normalizePresentation(null).mode).toBe('quality');
  });
});
