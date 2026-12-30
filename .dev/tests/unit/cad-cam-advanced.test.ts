import { describe, expect, test } from 'bun:test';
import { generateCamToolpaths } from '../../../packages/client/src/lib/cad/cam';
import {
  ADDITIVE_MACHINES,
  additiveBuild,
  additiveOrientationCandidates,
  cuttingParameters,
  cuttingToolpath,
  inspectionDeviation,
  nestParts,
  stockVerification,
} from '../../../packages/client/src/lib/cad/cam-additive';
import { postProcessCam } from '../../../packages/client/src/lib/cad/post-process-cam';
import { probeWorkOffsetUpdate } from '../../../packages/client/src/lib/cad/probe-work-offset-update';
import type {
  CadCamOperation,
  CadCamSetup,
  CadDesign,
} from '../../../packages/client/src/lib/cad-types';

const design = { features: [], camSetups: [] } as unknown as CadDesign;

function setup(operations: CadCamOperation[], extra: Partial<CadCamSetup> = {}): CadCamSetup {
  return {
    id: 'setup-1',
    name: 'Advanced',
    stock: { kind: 'box', sizeMm: [60, 40, 20], offsetMm: [0, 0, 0], originMm: [-30, -20, 0] },
    wcs: { originMm: [0, 0, 0], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mazak-millturn',
    materialId: 'aluminium-6061',
    operations,
    ...extra,
  };
}

function surfaceOp(
  kind: CadCamOperation['kind'],
  extra: Partial<CadCamOperation> = {},
): CadCamOperation {
  return {
    id: `op-${kind}`,
    name: kind,
    kind,
    toolId: 'em6-ball',
    geometry: { kind: 'rect', x: -25, y: -15, width: 50, height: 30 },
    topZMm: 20,
    depthMm: 10,
    stepdownMm: 2.5,
    stepoverFraction: 0.4,
    surface: { kind: 'dome', amplitudeMm: 10, baseZMm: 10 },
    ...extra,
  };
}

function generate(operations: CadCamOperation[], extra: Partial<CadCamSetup> = {}) {
  return generateCamToolpaths({ design, setup: setup(operations, extra), modelBounds: null });
}

describe('CAM 3D milling strategies', () => {
  test('every surface strategy produces cutting moves on the dome', () => {
    const kinds: CadCamOperation['kind'][] = [
      'adaptive-3d',
      'horizontal-clearing',
      'parallel-finishing',
      'contour-finishing',
      'scallop-finishing',
      'radial-finishing',
      'spiral-finishing',
      'morphed-spiral',
      'flow-finishing',
      'steep-shallow',
      'flat-finishing',
      'indexed-3plus2',
      'swarf',
      'multi-axis-contour',
    ];
    for (const kind of kinds) {
      const result = generate([surfaceOp(kind)]);
      const op = result.operations[0]!;
      expect(op.moves.some((m) => m.type === 'feed')).toBe(true);
      const feedZ = op.moves.filter((m) => m.type === 'feed').map((m) => m.z);
      // Finishing follows the dome: Z varies and stays in the stock band.
      if (kind === 'parallel-finishing') {
        expect(Math.max(...feedZ)).toBeGreaterThan(18);
        expect(Math.min(...feedZ)).toBeLessThan(13);
      }
    }
  });

  test('pencil finishing finds valley lines on a heightfield groove', () => {
    const grid = Array.from({ length: 21 }, (_, j) =>
      Array.from({ length: 21 }, (_, i) => Math.abs(i - 10) * 0.8 + Math.abs(j - 10) * 0.05),
    );
    const result = generate([
      surfaceOp('pencil-finishing', {
        surface: { kind: 'heightfield', baseZMm: 10, grid, gridBounds: [-25, -15, 25, 15] },
      }),
    ]);
    expect(result.operations[0]!.metrics?.valleyPoints).toBeGreaterThan(0);
    expect(result.operations[0]!.moves.some((m) => m.type === 'feed')).toBe(true);
  });

  test('rest machining only cuts where stock remains', () => {
    const full = generate([surfaceOp('adaptive-3d')]).operations[0]!;
    const rest = generate([surfaceOp('adaptive-3d', { restStockTopMm: 14 })]).operations[0]!;
    expect(rest.metrics?.restFraction).toBeGreaterThan(0);
    expect(rest.metrics?.restFraction).toBeLessThan(1);
    expect(rest.moves.length).toBeLessThan(full.moves.length);
  });

  test('scallop stepover follows the cusp-height formula', () => {
    const op = generate([surfaceOp('scallop-finishing', { scallopHeightMm: 0.01 })]).operations[0]!;
    // sqrt(8 * R(3) * 0.01) = 0.49mm, below the op stepover cap.
    expect(op.metrics?.scallopStepMm).toBeCloseTo(Math.sqrt(8 * 3 * 0.01), 2);
  });

  test('3+2 indexes the work plane and multi-axis clamps tool tilt', () => {
    const indexed = generate([
      surfaceOp('indexed-3plus2', { workPlane: { tiltDeg: 30, rotateDeg: 15 } }),
    ]).operations[0]!;
    expect(indexed.orientation).toEqual({ aDeg: 30, bDeg: 15 });
    expect(indexed.moves.every((m) => m.aDeg === 30 && m.bDeg === 15)).toBe(true);

    const multi = generate([
      surfaceOp('multi-axis-contour', { toolAxisTiltDeg: 80, maxToolAxisDeg: 30 }),
    ]).operations[0]!;
    const axes = multi.moves.filter((m) => m.toolAxis).map((m) => m.toolAxis!);
    expect(axes.length).toBeGreaterThan(0);
    for (const axis of axes) {
      const tilt = (Math.acos(Math.min(1, axis[2])) * 180) / Math.PI;
      expect(tilt).toBeLessThanOrEqual(30.5);
    }
    const gcode = postProcessCam({
      setup: setup([surfaceOp('multi-axis-contour')]),
      result: generate([surfaceOp('multi-axis-contour')]),
      options: { postId: 'mazak' },
    }).gcode;
    expect(gcode).toContain(' A');
    expect(gcode).toContain(' B');
  });

  test('external thread milling orbits outside the major diameter', () => {
    const base: CadCamOperation = {
      id: 'thread',
      name: 'Thread',
      kind: 'thread-mill',
      toolId: 'em3-flat',
      geometry: { kind: 'circle', cx: 0, cy: 0, radius: 10 },
      topZMm: 20,
      depthMm: 8,
      pitchMm: 1.5,
    };
    const internal = generate([base]).operations[0]!;
    const external = generate([{ ...base, threadSide: 'external' }]).operations[0]!;
    const maxRadius = (moves: typeof internal.moves) =>
      Math.max(...moves.filter((m) => m.type === 'feed').map((m) => Math.hypot(m.x, m.y)));
    expect(maxRadius(internal.moves)).toBeLessThan(10);
    expect(maxRadius(external.moves)).toBeGreaterThan(10);
  });
});

describe('CAM turning', () => {
  const profile: CadCamOperation['geometry'] = {
    kind: 'polyline',
    points: [
      [0, 15],
      [20, 15],
      [25, 10],
      [45, 10],
    ],
  };
  const latheSetup = {
    machineId: 'lathe-2axis',
    lathe: {
      chuckDiameterMm: 160,
      chuckLengthMm: 60,
      stockDiameterMm: 34,
      stockLengthMm: 60,
      maxSpindleRpm: 3000,
      subSpindle: true,
    },
  } satisfies Partial<CadCamSetup>;
  const turnOp = (kind: CadCamOperation['kind'], extra: Partial<CadCamOperation> = {}) =>
    ({
      id: `op-${kind}`,
      name: kind,
      kind,
      toolId: kind === 'turn-drill' ? 'drill5' : 'turn-cnmg',
      geometry: profile,
      depthMm: 5,
      stepdownMm: 1.5,
      ...extra,
    }) as CadCamOperation;

  test('roughing is grooving-aware and finishing follows the profile', () => {
    const rough = generate(
      [turnOp('turn-rough', { grooves: [{ zMm: 22, widthMm: 3, depthMm: 6 }] })],
      latheSetup,
    ).operations[0]!;
    expect(rough.metrics?.passes).toBeGreaterThan(1);
    expect(rough.warnings.some((w) => w.includes('groove'))).toBe(true);
    const finish = generate([turnOp('turn-finish')], latheSetup).operations[0]!;
    const diameters = finish.moves.filter((m) => m.type === 'feed').map((m) => m.x);
    expect(Math.max(...diameters)).toBeCloseTo(30.32, 1);
    expect(Math.min(...diameters)).toBeCloseTo(20.32, 1);
  });

  test('groove, parting, thread, drill, live-tool and transfer cycles', () => {
    const groove = generate(
      [turnOp('groove-part', { grooveZMm: 22, grooveWidthMm: 4 })],
      latheSetup,
    ).operations[0]!;
    expect(groove.turning?.cycle).toBe('groove');
    const part = generate([turnOp('groove-part', { grooveZMm: 46, parting: true })], latheSetup)
      .operations[0]!;
    expect(Math.min(...part.moves.map((m) => m.x))).toBe(0);

    const thread = generate(
      [turnOp('thread-turn', { pitchMm: 1.5, threadStarts: 2, infeed: 'flank' })],
      latheSetup,
    ).operations[0]!;
    expect(thread.turning).toMatchObject({ cycle: 'thread', starts: 2, infeed: 'flank' });
    expect(thread.metrics?.leadMm).toBe(3);

    const drill = generate([turnOp('turn-drill', { depthMm: 20 })], latheSetup).operations[0]!;
    expect(drill.moves.some((m) => m.x === 0 && m.z < 30)).toBe(true);

    const live = generate(
      [
        turnOp('live-tool', {
          geometry: {
            kind: 'points',
            points: [
              [10, 0],
              [10, 90],
              [10, 180],
            ],
          },
          liveToolMode: 'cross-drill',
        }),
      ],
      { ...latheSetup, machineId: 'mazak-millturn' },
    ).operations[0]!;
    expect(live.metrics?.holes).toBe(3);
    expect(live.moves.some((m) => m.cDeg === 90)).toBe(true);

    const transfer = generate([turnOp('subspindle-transfer')], latheSetup).operations[0]!;
    expect(transfer.turning?.events?.length).toBe(6);

    const gcode = postProcessCam({
      setup: setup([turnOp('thread-turn', { pitchMm: 1.5 })], latheSetup),
      result: generate([turnOp('thread-turn', { pitchMm: 1.5 })], latheSetup),
      options: { postId: 'fanuc' },
    }).gcode;
    expect(gcode).toContain('G76');
    expect(gcode).toContain('G50 S3000');
  });

  test('probing cycles emit macros and offset update solves rotation', () => {
    const probe = generate([
      surfaceOp('probe', {
        probeKind: 'bore',
        geometry: { kind: 'circle', cx: 0, cy: 0, radius: 12 },
      }),
    ]).operations[0]!;
    expect(probe.probe?.kind).toBe('bore');
    expect(probe.probe?.points.length).toBe(4);
    expect(probe.probe?.macros[0]).toContain('P9814');

    const nominal: Array<[number, number, number]> = [
      [-10, 0, 5],
      [10, 0, 5],
    ];
    const angle = (2 * Math.PI) / 180;
    const measured = nominal.map(
      ([x, y, z]) =>
        [
          x * Math.cos(angle) - y * Math.sin(angle) + 0.3,
          x * Math.sin(angle) + y * Math.cos(angle) - 0.2,
          z + 0.1,
        ] as [number, number, number],
    );
    const update = probeWorkOffsetUpdate({ nominal, measured });
    expect(update.rotationDeg).toBeCloseTo(2, 3);
    expect(update.offsetDeltaMm[0]).toBeCloseTo(0.3, 3);
    expect(update.residualMm).toBeLessThan(1e-6);
  });
});

describe('CAM additive, cutting, inspection', () => {
  test('machine catalogue covers FFF/SLA/SLS/metal', () => {
    expect(ADDITIVE_MACHINES.map((m) => m.process).sort()).toEqual(['fff', 'metal', 'sla', 'sls']);
  });

  test('orientation optimisation prefers the low-support orientation', () => {
    const machine = ADDITIVE_MACHINES.find((m) => m.id === 'metal-dmls')!;
    const candidates = additiveOrientationCandidates({
      machine,
      shape: { kind: 'sphere', sizeMm: [40, 40, 40] },
    });
    expect(candidates[0]!.score).toBeLessThanOrEqual(candidates[candidates.length - 1]!.score);
    expect(candidates.every((c) => c.fitsBuildVolume)).toBe(true);
  });

  test('build slices, supports and exports a 3MF with both objects', () => {
    const build = additiveBuild({
      machineId: 'fff-generic',
      shape: { kind: 'sphere', sizeMm: [40, 40, 40] },
      layerHeightMm: 0.2,
      orientationId: 'as-modelled',
    });
    expect(build.layerCount).toBe(200);
    expect(build.partVolumeMm3).toBeCloseTo((4 / 3) * Math.PI * 8000, -2);
    expect(build.massGrams).toBeGreaterThan(0);
    expect(build.threeMfParts['3D/3dmodel.model']).toContain('name="part"');
    expect(build.supportPillars.length).toBeGreaterThan(0);
    expect(build.threeMfParts['3D/3dmodel.model']).toContain('name="supports"');
    expect(build.threeMfParts['[Content_Types].xml']).toContain('3dmanufacturing');
  });

  test('cutting applies kerf compensation and process parameters', () => {
    const laser = cuttingParameters('laser', 'steel', 3);
    const plasma = cuttingParameters('plasma', 'steel', 3);
    expect(plasma.kerfMm).toBeGreaterThan(laser.kerfMm);
    const cut = cuttingToolpath({
      process: 'laser',
      materialId: 'aluminium-6061',
      thicknessMm: 2,
      profiles: [
        { geometry: { kind: 'rect', x: 0, y: 0, width: 50, height: 30 } },
        { geometry: { kind: 'circle', cx: 25, cy: 15, radius: 6 }, hole: true },
      ],
    });
    expect(cut.piercePoints.length).toBe(2);
    expect(cut.cutLengthMm).toBeGreaterThan(160);
    expect(cut.gcode).toContain('M3');
    // Outer profile grew by kerf/2: max X beyond 50.
    expect(Math.max(...cut.moves.map((m) => m.x))).toBeGreaterThan(50);
  });

  test('nesting packs flat patterns across sheets with utilisation', () => {
    const nested = nestParts({
      parts: [
        { id: 'panel', widthMm: 400, heightMm: 300, quantity: 3 },
        { id: 'bracket', widthMm: 120, heightMm: 80, quantity: 6 },
      ],
      sheetWidthMm: 1000,
      sheetHeightMm: 500,
      spacingMm: 5,
      marginMm: 10,
    });
    expect(nested.placements.length).toBe(9);
    expect(nested.unplaced.length).toBe(0);
    expect(nested.utilisation).toBeGreaterThan(0.3);
    expect(nested.utilisation).toBeLessThanOrEqual(1);
  });

  test('inspection deviation and per-operation stock verification', () => {
    const surface = { kind: 'dome', amplitudeMm: 10, baseZMm: 10 } as const;
    const bounds = { minX: -25, minY: -15, maxX: 25, maxY: 15 };
    const onSurface = inspectionDeviation({
      surface,
      bounds,
      baseZMm: 10,
      measuredPoints: [
        [0, 0, 20],
        [-25, 0, 10],
      ],
      toleranceMm: 0.1,
    });
    expect(onSurface.pass).toBe(true);
    const off = inspectionDeviation({
      surface,
      bounds,
      baseZMm: 10,
      measuredPoints: [[0, 0, 20.5]],
      toleranceMm: 0.1,
    });
    expect(off.pass).toBe(false);
    expect(off.maxDeviationMm).toBeCloseTo(0.5, 6);

    const result = generate(
      [surfaceOp('horizontal-clearing'), surfaceOp('parallel-finishing', { id: 'op-finish' })],
      {
        stock: { kind: 'box', sizeMm: [50, 30, 20], offsetMm: [0, 0, 0], originMm: [-25, -15, 0] },
      },
    );
    const verification = stockVerification({
      result,
      stockBounds: result.stockBounds,
      surface,
    });
    expect(verification.length).toBe(2);
    expect(verification[1]!.completeFraction).toBeGreaterThan(verification[0]!.completeFraction);
    expect(verification[1]!.remainingVolumeMm3).toBeLessThan(verification[0]!.remainingVolumeMm3);
  });
});
