import { describe, expect, test } from 'bun:test';
import {
  applyCamTemplate,
  CAM_MACHINES,
  CAM_TOOL_LIBRARY,
  camSetupHash,
  camSetupStale,
  camSpeedsFeeds,
  exportCamTools,
  generateCamToolpaths,
  importCamTools,
  offsetPolygon,
  resolveStockBounds,
} from '../../../packages/client/src/lib/cad/cam';
import { camSetupSheet } from '../../../packages/client/src/lib/cad/cam-setup-sheet';
import { postProcessCam } from '../../../packages/client/src/lib/cad/post-process-cam';
import { simulateCamToolpaths } from '../../../packages/client/src/lib/cad/simulate-cam-toolpaths';
import type { CadCamSetup, CadDesign } from '../../../packages/client/src/lib/cad-types';

const design: CadDesign = { version: 1, units: 'mm', features: [] };
const modelBounds = {
  min: [-25, -15, 0] as [number, number, number],
  max: [25, 15, 10] as [number, number, number],
};

function setup(): CadCamSetup {
  return {
    id: 'setup-1',
    name: 'Setup 1',
    stock: { kind: 'from-body', sizeMm: [54, 34, 12], offsetMm: [2, 2, 2] },
    wcs: { originMm: [0, 0, 12], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mill-3axis',
    materialId: 'aluminium-6061',
    fixtureName: 'Vice',
    operations: [
      {
        id: 'face',
        name: 'Face',
        kind: 'face',
        toolId: 'em10-flat',
        geometry: { kind: 'rect', x: -27, y: -17, width: 54, height: 34 },
        depthMm: 2,
        stepdownMm: 2,
      },
      {
        id: 'pocket',
        name: 'Pocket',
        kind: 'pocket',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -15, y: -10, width: 30, height: 20 },
        depthMm: 5,
        stepdownMm: 2.5,
        finishingPasses: 1,
      },
      {
        id: 'contour',
        name: 'Contour',
        kind: 'contour',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -25, y: -15, width: 50, height: 30 },
        depthMm: 10,
        stepdownMm: 5,
        tabs: { count: 4, widthMm: 6, heightMm: 1.5 },
      },
      {
        id: 'drill',
        name: 'Drill',
        kind: 'drill',
        toolId: 'drill5',
        geometry: {
          kind: 'points',
          points: [
            [-20, -10],
            [20, -10],
            [20, 10],
            [-20, 10],
          ],
        },
        depthMm: 12,
        drillCycle: 'peck',
        peckMm: 3,
      },
    ],
  };
}

describe('cad cam engine', () => {
  test('speeds and feeds from presets, clamped to machine', () => {
    const tool = CAM_TOOL_LIBRARY.find((t) => t.id === 'em6-flat')!;
    const alu = camSpeedsFeeds(tool, 'aluminium-6061', CAM_MACHINES[0]!);
    // 300 m/min on 6mm -> ~15915 rpm, clamped to 12000.
    expect(alu.spindleRpm).toBe(12000);
    expect(alu.feedMmMin).toBeGreaterThan(1000);
    const steel = camSpeedsFeeds(tool, 'steel-mild', CAM_MACHINES[0]!);
    expect(steel.spindleRpm).toBeLessThan(alu.spindleRpm);
    const tap = CAM_TOOL_LIBRARY.find((t) => t.id === 'tap-m6')!;
    const tapSpeeds = camSpeedsFeeds(tap, 'aluminium-6061', CAM_MACHINES[0]!);
    expect(tapSpeeds.feedMmMin).toBe(tapSpeeds.spindleRpm * 1);
  });

  test('stock from body expands by offsets, top only', () => {
    const bounds = resolveStockBounds(setup(), modelBounds);
    expect(bounds.min).toEqual([-27, -17, 0]);
    expect(bounds.max).toEqual([27, 17, 12]);
  });

  test('polygon offset insets and collapses honestly', () => {
    const rect: Array<[number, number]> = [
      [-15, -10],
      [15, -10],
      [15, 10],
      [-15, 10],
    ];
    const inset = offsetPolygon(rect, -3)!;
    expect(Math.max(...inset.map((p) => p[0]))).toBeCloseTo(12);
    expect(offsetPolygon(rect, -11)).toBeNull();
    const outset = offsetPolygon(rect, 3)!;
    expect(Math.max(...outset.map((p) => p[0]))).toBeCloseTo(18);
  });

  test('toolpaths generate in WCS with tabs, time and tool changes', () => {
    const result = generateCamToolpaths({ design, setup: setup(), modelBounds });
    expect(result.operations).toHaveLength(4);
    expect(result.toolChanges).toBe(3);
    expect(result.totalTimeSeconds).toBeGreaterThan(0);
    const face = result.operations[0]!;
    // WCS origin at stock top: face pass at z = -2.
    const faceCut = face.moves.filter((m) => m.type === 'feed');
    expect(Math.min(...faceCut.map((m) => m.z))).toBeCloseTo(-2);
    const contour = result.operations[2]!;
    // Tabs lift the final pass above the -10 (model 2 -> WCS -10) floor.
    const contourZ = contour.moves.filter((m) => m.type === 'feed').map((m) => m.z);
    expect(Math.min(...contourZ)).toBeCloseTo(-10);
    expect(contourZ.some((z) => z > -9 && z < -8)).toBe(true);
    const drill = result.operations[3]!;
    expect(drill.drill?.points).toHaveLength(4);
    expect(drill.drill?.depthZMm).toBeCloseTo(-12);
  });

  test('stale hash changes when an operation changes', () => {
    const base = setup();
    const tools = CAM_TOOL_LIBRARY;
    const hash = camSetupHash(base, tools, modelBounds);
    expect(camSetupStale({ ...base, generatedHash: hash }, tools, modelBounds)).toBe(false);
    const changed = {
      ...base,
      generatedHash: hash,
      operations: base.operations.map((op, i) => (i === 0 ? { ...op, depthMm: 3 } : op)),
    };
    expect(camSetupStale(changed, tools, modelBounds)).toBe(true);
  });

  test('simulation removes stock and reports no gouge for a sane setup', () => {
    const current = setup();
    const result = generateCamToolpaths({ design, setup: current, modelBounds });
    const sim = simulateCamToolpaths({ design, setup: current, result, modelBounds });
    expect(sim.removedVolumeMm3).toBeGreaterThan(0);
    expect(sim.remainingFraction).toBeLessThan(1);
    expect(sim.remainingFraction).toBeGreaterThan(0);
    expect(sim.gougeCells).toBe(0);
    expect(sim.heightsMm).toHaveLength(sim.gridX * sim.gridY);
  });

  test('posts: fanuc canned cycle, grbl expanded, setup sheet', () => {
    const current = setup();
    const result = generateCamToolpaths({ design, setup: current, modelBounds });
    const fanuc = postProcessCam({
      setup: current,
      result,
      options: { postId: 'fanuc', programNumber: 42 },
    });
    expect(fanuc.gcode).toContain('O42');
    expect(fanuc.gcode).toContain('G83');
    expect(fanuc.gcode).toContain('M6');
    expect(fanuc.gcode).toContain('M30');
    const grbl = postProcessCam({ setup: current, result, options: { postId: 'grbl' } });
    expect(grbl.gcode.match(/G8\d/g)).toEqual(['G80']);
    expect(grbl.gcode).toContain('M2');
    const sheet = camSetupSheet({ design, setup: current, result });
    expect(sheet).toContain('Setup sheet: Setup 1');
    expect(sheet).toContain('Pocket');
  });

  test('tool import/export and template apply round-trip', () => {
    const exported = exportCamTools(CAM_TOOL_LIBRARY.slice(0, 3));
    const imported = importCamTools(exported);
    expect(imported).toHaveLength(3);
    expect(imported[0]!.id).toBe('em6-flat');
    const op = setup().operations[1]!;
    const applied = applyCamTemplate(op, {
      id: 't1',
      name: 'Rough pocket',
      kind: 'pocket',
      params: { depthMm: 8, stepoverFraction: 0.7 },
    });
    expect(applied.depthMm).toBe(8);
    expect(applied.geometry).toEqual(op.geometry);
  });
});
