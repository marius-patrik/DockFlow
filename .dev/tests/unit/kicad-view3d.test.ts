import { describe, expect, test } from 'bun:test';
import { emptyBoard, type FootprintInstance } from '../../../packages/client/src/lib/kicad/board';
import {
  boardOutline,
  buildBoardScene,
  componentCollisions,
  componentHeight,
  exportGltf,
  exportVrml,
  measure3d,
} from '../../../packages/client/src/lib/kicad/view3d';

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
      layers: ['F.Cu'],
      netId: 1,
    },
    {
      number: '2',
      type: 'smd',
      shape: 'rect',
      x: 1,
      y: 0,
      width: 1,
      height: 1.2,
      layers: ['F.Cu'],
      netId: 2,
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
  b.footprints.push(fp('R1', 10, 10), fp('R2', 11, 10), fp('U1', 30, 20, 'B.Cu'));
  b.tracks.push({ uuid: 't', start: [9, 10], end: [20, 10], width: 0.25, layer: 'F.Cu', netId: 1 });
  return b;
};

describe('kicad view3d', () => {
  test('outline from Edge.Cuts rect', () => {
    expect(boardOutline(board())).toEqual([
      [0, 0],
      [50, 0],
      [50, 40],
      [0, 40],
    ]);
  });
  test('scene: substrate, copper, silk toggle, bottom component below board', () => {
    const scene = buildBoardScene(board());
    const substrate = scene.boxes.find((b) => b.kind === 'substrate')!;
    expect(substrate.size).toEqual([50, 40, 1.6]);
    expect(substrate.center[2]).toBeCloseTo(-0.8);
    expect(scene.boxes.some((b) => b.kind === 'copper')).toBe(true);
    const u1 = scene.boxes.find((b) => b.reference === 'U1' && b.kind === 'component')!;
    expect(u1.center[2]).toBeLessThan(-1.6);
    expect(
      buildBoardScene(board(), { showCopper: false }).boxes.some((b) => b.kind === 'copper'),
    ).toBe(false);
  });
  test('height estimates + model override + placeholder + explode', () => {
    expect(componentHeight('Capacitor_THT:CP_Radial_D10')).toBe(11);
    expect(componentHeight('Package_SO:SOIC-8')).toBe(1.6);
    const scene = buildBoardScene(board(), {
      explode: 1,
      models: { R1: { height: 5, missing: true } },
    });
    const r1 = scene.boxes.find((b) => b.reference === 'R1' && b.kind === 'placeholder')!;
    expect(r1.size[2]).toBe(5);
    expect(r1.center[2]).toBeCloseTo(2.5 + 12);
  });
  test('collisions: overlapping same-side only, clearance report', () => {
    const hits = componentCollisions(board());
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ a: 'R1', b: 'R2' });
    expect(hits[0]!.overlap).toBeGreaterThan(0);
    const b = board();
    b.footprints[1]!.x = 14;
    expect(componentCollisions(b, { minClearance: 2 })).toHaveLength(1);
    expect(componentCollisions(b)).toHaveLength(0);
  });
  test('measure + glTF + VRML export', () => {
    expect(measure3d([0, 0, 0], [3, 4, 0]).distance).toBe(5);
    const gltf = JSON.parse(exportGltf(board()));
    expect(gltf.asset.version).toBe('2.0');
    expect(gltf.nodes.length).toBeGreaterThan(5);
    expect(gltf.buffers[0].uri).toStartWith('data:application/octet-stream;base64,');
    const substrate = gltf.nodes.find((n: { name: string }) => n.name === 'substrate');
    expect(substrate.scale[0]).toBeCloseTo(0.05);
    expect(exportVrml(board())).toContain('#VRML V2.0 utf8');
    expect(exportVrml(board())).toContain('R1');
  });
});
