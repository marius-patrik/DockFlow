import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import type { Track, Via } from '@dockflow/plugin-pcb/functions/board';
import { STACKUP_PRESETS } from '@dockflow/plugin-pcb/functions/board-setup';
=======
import { STACKUP_PRESETS } from '@dockflow/plugin-pcb/functions/board-setup';
import type { Track, Via } from '../../../packages/client/src/lib/kicad/board';
>>>>>>> origin/agent/fix-final-devtools
import { pdnNetEstimate, pdnReport } from '../../../plugins/pcb/functions/pdn-analysis';

const stackup = STACKUP_PRESETS.find((entry) => entry.id === '2l-1.6')?.stackup;
if (!stackup) throw new Error('missing 2l-1.6 preset');
const nets = [
  { id: 1, name: 'VBUS' },
  { id: 2, name: 'GND' },
];
const track = (
  uuid: string,
  start: [number, number],
  end: [number, number],
  extra = {},
): Track => ({
  uuid,
  start,
  end,
  width: 1,
  layer: 'F.Cu',
  netId: 1,
  ...extra,
});
const base = {
  nets,
  stackup,
  netId: 1,
  currentA: 1,
  source: [0, 0] as [number, number],
  sink: [10, 0] as [number, number],
};

describe('kicad PDN estimate', () => {
  test('single 10mm x 1mm 1oz track: hand-computed drop and density at 1A', () => {
    const estimate = pdnNetEstimate({ ...base, tracks: [track('t1', [0, 0], [10, 0])], vias: [] });
    // rho(25C)=1.68e-8*(1+0.00393*5); R=rho*0.01/(1e-3*35e-6) = 4.894 mOhm.
    expect(estimate.voltageDropV).toBeCloseTo(0.004894, 5);
    expect(estimate.effectiveResistanceOhm).toBeCloseTo(0.004894, 5);
    expect(estimate.powerW).toBeCloseTo(0.004894, 5);
    expect(estimate.segments).toHaveLength(1);
    expect(estimate.segments[0]?.currentA).toBeCloseTo(1);
    // 1A over 1mm x 0.035mm copper.
    expect(estimate.maxCurrentDensityAmm2).toBeCloseTo(28.57, 1);
    expect(estimate.bottleneck?.uuid).toBe('t1');
    expect(estimate.withinBudget).toBeNull();
    expect(estimate.assumptions.join(' ')).toContain('zone/pour copper');
  });

  test('parallel copper shares current: two identical tracks halve the drop', () => {
    const estimate = pdnNetEstimate({
      ...base,
      tracks: [track('t1', [0, 0], [10, 0]), track('t2', [0, 0], [10, 0])],
      vias: [],
      maxVoltageDropV: 0.003,
    });
    expect(estimate.voltageDropV).toBeCloseTo(0.002447, 5);
    for (const segment of estimate.segments) expect(Math.abs(segment.currentA)).toBeCloseTo(0.5);
    expect(estimate.withinBudget).toBe(true);
  });

  test('via barrel carries the current between layers and adds its drop', () => {
    const via: Via = {
      uuid: 'v1',
      x: 5,
      y: 0,
      size: 0.6,
      drill: 0.3,
      layers: ['F.Cu', 'B.Cu'],
      netId: 1,
    };
    const estimate = pdnNetEstimate({
      ...base,
      tracks: [track('t1', [0, 0], [5, 0]), track('t2', [5, 0], [10, 0], { layer: 'B.Cu' })],
      vias: [via],
    });
    expect(estimate.segments).toHaveLength(3);
    const barrel = estimate.segments.find((segment) => segment.kind === 'via');
    expect(barrel?.layer).toBe('F.Cu→B.Cu');
    expect(Math.abs(barrel?.currentA ?? 0)).toBeCloseTo(1);
    expect(barrel?.lengthMm).toBeCloseTo(1.545, 2); // copper-centre span of 2l-1.6
    // Tracks alone would be 4.894 mV; the barrel adds on top.
    expect(estimate.voltageDropV).toBeGreaterThan(0.004894);
  });

  test('narrow segment is the bottleneck by utilisation', () => {
    const estimate = pdnNetEstimate({
      ...base,
      currentA: 3,
      tracks: [track('wide', [0, 0], [5, 0]), track('narrow', [5, 0], [10, 0], { width: 0.25 })],
      vias: [],
    });
    expect(estimate.bottleneck?.uuid).toBe('narrow');
    expect(estimate.bottleneck?.utilisation).toBeGreaterThan(1);
    expect(estimate.bottleneck?.currentDensityAmm2).toBeCloseTo(3 / (0.25 * 0.035), 0);
  });

  test('report orders nets worst-drop first', () => {
    const report = pdnReport({
      nets,
      stackup,
      tracks: [
        track('t1', [0, 0], [10, 0]),
        track('g1', [0, 5], [10, 5], { netId: 2, width: 0.25 }),
      ],
      vias: [],
      requests: [
        { netId: 1, currentA: 1, source: [0, 0], sink: [10, 0] },
        { netId: 2, currentA: 1, source: [0, 5], sink: [10, 5] },
      ],
    });
    expect(report.map((entry) => entry.netName)).toEqual(['GND', 'VBUS']);
  });

  test('refuses by name: unknown net, no copper, off-copper source, disconnected sink', () => {
    const tracks = [track('t1', [0, 0], [10, 0]), track('t2', [20, 0], [30, 0])];
    expect(() => pdnNetEstimate({ ...base, netId: 9, tracks, vias: [] })).toThrow('Net 9');
    expect(() => pdnNetEstimate({ ...base, tracks: [], vias: [] })).toThrow('no routed tracks');
    expect(() => pdnNetEstimate({ ...base, source: [0, 40], tracks, vias: [] })).toThrow(
      'snap tolerance',
    );
    expect(() => pdnNetEstimate({ ...base, sink: [30, 0], tracks, vias: [] })).toThrow(
      'disconnected',
    );
    expect(() =>
      pdnNetEstimate({
        ...base,
        tracks: [track('t1', [0, 0], [10, 0], { layer: 'In9.Cu' })],
        vias: [],
      }),
    ).toThrow('In9.Cu');
  });
});
