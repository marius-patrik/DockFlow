import { describe, expect, test } from 'bun:test';
import { measureGeometry } from '../../src/lib/geometry-probe/measure-geometry';
import type { ProbeInput, ProbeRect } from '../../src/lib/geometry-probe/probe-types';
import {
  formatProbeValue,
  summariseMeasurements,
} from '../../src/lib/geometry-probe/summarise-measurements';

const rect = (id: string, left: number, top: number, right: number, bottom: number): ProbeRect => ({
  id,
  label: id,
  left,
  top,
  right,
  bottom,
});

/** Stock shell at spacing 4: titlebar elements 4px apart, 4px insets. */
function stockInput(): ProbeInput {
  return {
    spacing: 4,
    mainGap: 4,
    viewport: { width: 1200, height: 800 },
    regions: [
      {
        id: 'titlebar',
        label: 'Titlebar',
        axis: 'x',
        rect: rect('titlebar', 0, 0, 1200, 35),
        elements: [rect('menubar', 4, 4, 104, 31), rect('omnibar', 108, 4, 408, 31)],
      },
      {
        id: 'sidebar',
        label: 'Sidebar',
        axis: 'y',
        rect: rect('sidebar', 0, 35, 300, 778),
        elements: [rect('pinned', 0, 39, 296, 139), rect('tree', 0, 143, 296, 774)],
      },
    ],
    mainCard: rect('main', 302, 37, 1198, 776),
  };
}

describe('geometry probe engine', () => {
  test('stock shell: every junction passes', () => {
    const measurements = measureGeometry(stockInput());
    const summary = summariseMeasurements(measurements);
    expect(summary.counts.fail).toBe(0);
    expect(summary.counts.warn).toBe(0);
    expect(summary.counts.pass).toBeGreaterThanOrEqual(6);
    // Right/bottom main insets are the half gap (2px); left/top face
    // chrome and are not asserted against the window edge.
    const main = measurements.filter((m) => m.kind === 'main-inset');
    expect(main.map((m) => m.id)).toEqual(['main:inset-right']);
    expect(main.every((m) => m.value === 2 && m.status === 'pass')).toBe(true);
  });

  test('double-spacing junction fails, flex space is info, overlap fails', () => {
    const input = stockInput();
    input.regions[0]!.elements = [
      rect('a', 4, 4, 104, 31),
      rect('b', 112, 4, 212, 31), // 8px = 2x: margin + padding stacked
      rect('c', 900, 4, 1000, 31), // flex space before margin-auto cluster
      rect('d', 998, 4, 1098, 31), // overlaps c by 2px
    ];
    const gaps = measureGeometry(input).filter(
      (m) => m.kind === 'sibling-gap' && m.id.startsWith('titlebar'),
    );
    expect(gaps.map((m) => [m.value, m.status])).toEqual([
      [8, 'info'],
      [688, 'info'],
      [-2, 'fail'],
    ]);
  });

  test('too-small gap and wrong inset fail; 1px off warns', () => {
    const input = stockInput();
    input.regions[0]!.elements = [rect('a', 5, 4, 104, 31), rect('b', 106, 4, 206, 31)];
    const measurements = measureGeometry(input);
    const inset = measurements.find((m) => m.id === 'titlebar:inset-start');
    expect(inset?.status).toBe('warn'); // 5 vs 4
    const gap = measurements.find((m) => m.kind === 'sibling-gap' && m.id.startsWith('titlebar'));
    expect(gap?.value).toBe(2);
    expect(gap?.status).toBe('fail');
  });

  test('fractional origin warns', () => {
    const input = stockInput();
    input.regions[0]!.elements[0] = rect('menubar', 4.5, 4, 104.5, 31);
    const fractional = measureGeometry(input).filter((m) => m.kind === 'fractional');
    expect(fractional).toHaveLength(1);
    expect(fractional[0]!.status).toBe('warn');
    expect(fractional[0]!.value).toBe(0.5);
  });

  test('dock offset asserts against the setting; rail pitch is button + spacing', () => {
    const input = stockInput();
    input.dockOffset = 4;
    input.pinned = {
      kind: 'dock-floating',
      rect: rect('dock', 400, 740, 800, 796),
      buttons: [rect('one', 408, 748, 440, 780), rect('two', 444, 748, 476, 780)],
    };
    const measurements = measureGeometry(input);
    const offset = measurements.find((m) => m.kind === 'dock-offset');
    expect(offset?.value).toBe(4);
    expect(offset?.status).toBe('pass');
    const pitch = measurements.find((m) => m.kind === 'rail-pitch');
    expect(pitch?.value).toBe(36);
    expect(pitch?.expected).toBe(36);
    expect(pitch?.status).toBe('pass');

    input.pinned.rect = rect('dock', 400, 730, 800, 786); // floated 14px up
    const floated = measureGeometry(input).find((m) => m.kind === 'dock-offset');
    expect(floated?.value).toBe(14);
    expect(floated?.status).toBe('fail');
  });

  test('summary orders fails before warns by error size; values format cleanly', () => {
    const input = stockInput();
    input.regions[0]!.elements = [rect('a', 6, 4, 104, 31), rect('b', 105, 4, 205, 31)];
    const summary = summariseMeasurements(measureGeometry(input));
    expect(summary.problems[0]!.status).toBe('fail');
    expect(formatProbeValue(4)).toBe('4px');
    expect(formatProbeValue(4.5)).toBe('4.5px');
    expect(formatProbeValue(-0.04)).toBe('0px');
    expect(formatProbeValue(-2)).toBe('-2px');
  });

  test('empty regions and zero-size elements are skipped', () => {
    const input = stockInput();
    input.regions.push({
      id: 'statusbar',
      label: 'Status bar',
      axis: 'x',
      rect: rect('statusbar', 0, 778, 1200, 800),
      elements: [rect('hidden', 4, 782, 4, 796)],
    });
    expect(measureGeometry(input).some((m) => m.id.startsWith('statusbar'))).toBe(false);
  });
});
