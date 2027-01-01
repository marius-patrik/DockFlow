import { describe, expect, test } from 'bun:test';
import { formatProbeValue } from '../../../packages/client/src/lib/geometry-probe/format-probe-value';
import { measureGeometry } from '../../../packages/client/src/lib/geometry-probe/measure-geometry';
import type {
  ProbeInput,
  ProbeRect,
} from '../../../packages/client/src/lib/geometry-probe/probe-types';
import { resolveTokenPx } from '../../../packages/client/src/lib/geometry-probe/resolve-token-px';
import { summariseMeasurements } from '../../../packages/client/src/lib/geometry-probe/summarise-measurements';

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
    shellRoot: rect('shell', 0, 0, 1200, 800),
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
    // Main insets are the half gap (2px) from chrome edges (left/top)
    // and the window edge (right); bottom faces the statusbar far
    // beyond half gap in this fixture and is not asserted.
    const main = measurements.filter((m) => m.kind === 'main-inset');
    expect(main.map((m) => m.id)).toEqual([
      'main:inset-left',
      'main:inset-top',
      'main:inset-right',
    ]);
    expect(main.every((m) => m.value === 2 && m.status === 'pass')).toBe(true);
  });

  test('shell frame fills the viewport; a right-only inset fails (issue #1824)', () => {
    const stock = measureGeometry(stockInput()).filter((m) => m.kind === 'shell-inset');
    expect(stock.map((m) => [m.id, m.value, m.expected, m.status])).toEqual([
      ['shell:inset-left', 0, 0, 'pass'],
      ['shell:inset-top', 0, 0, 'pass'],
      ['shell:inset-right', 0, 0, 'pass'],
      ['shell:inset-bottom', 0, 0, 'pass'],
    ]);

    // The reserved root scrollbar gutter: frame ends 10px short of
    // the right window edge, flush on the left.
    const input = stockInput();
    input.shellRoot = rect('shell', 0, 0, 1190, 800);
    const gutter = measureGeometry(input).filter((m) => m.kind === 'shell-inset');
    expect(gutter.map((m) => [m.id, m.value, m.status])).toEqual([
      ['shell:inset-left', 0, 'pass'],
      ['shell:inset-top', 0, 'pass'],
      ['shell:inset-right', 10, 'fail'],
      ['shell:inset-bottom', 0, 'pass'],
    ]);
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

  test('rail pitch uses the surface gap token, not shell spacing', () => {
    const input = stockInput();
    // macOS-style dock: 48px buttons, --dock-gap 6px, shell spacing 4.
    input.pinned = {
      kind: 'dock-floating',
      rect: rect('dock', 400, 740, 800, 796),
      buttons: [rect('one', 408, 748, 456, 796), rect('two', 462, 748, 510, 796)],
      gap: 6,
    };
    const pitch = measureGeometry(input).find((m) => m.kind === 'rail-pitch');
    expect(pitch?.value).toBe(54);
    expect(pitch?.expected).toBe(54);
    expect(pitch?.status).toBe('pass');
  });

  test('labelled taskbar pitch uses mean button width; separator is info, tight fails', () => {
    const input = stockInput();
    input.pinned = {
      kind: 'activity-bar-horizontal',
      rect: rect('taskbar', 0, 766, 1200, 800),
      buttons: [
        rect('wide', 4, 768, 84, 798), // 80 wide
        rect('narrow', 87, 768, 147, 798), // 60 wide, 3px gap: pitch 73 = 70 + 3
        rect('after-separator', 160, 768, 220, 798), // separator between: pitch 73
        rect('tight', 221, 768, 281, 798), // 1px gap: pitch 61 < 63
      ],
      gap: 3,
    };
    const pitches = measureGeometry(input).filter((m) => m.kind === 'rail-pitch');
    expect(pitches.map((m) => [m.value, m.expected, m.status])).toEqual([
      [73, 73, 'pass'],
      [73, 63, 'info'],
      [61, 63, 'fail'],
    ]);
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

  test('derived tokens resolve through layout; 0 is a real value', () => {
    const declared: Record<string, string> = {
      '--main-gap': 'round(calc(0px * 1), 2px)',
      '--shell-spacing': 'max(var(--main-gap), 4px)',
    };
    const widths: Record<string, number> = { '--main-gap': 0, '--shell-spacing': 4 };
    const doc = {
      documentElement: {},
      defaultView: {
        getComputedStyle: () => ({
          getPropertyValue: (name: string) => declared[name] ?? '',
        }),
      },
      createElement: () => {
        const el = {
          style: { cssText: '' },
          getBoundingClientRect: () => ({
            width: widths[el.style.cssText.match(/var\((--[\w-]+)\)/)?.[1] ?? ''] ?? 0,
          }),
          remove: () => undefined,
        };
        return el;
      },
      body: { appendChild: () => undefined },
    } as unknown as Document;
    expect(resolveTokenPx('--main-gap', 4, doc)).toBe(0);
    expect(resolveTokenPx('--shell-spacing', 99, doc)).toBe(4);
    expect(resolveTokenPx('--undeclared', 7, doc)).toBe(7);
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

describe('geometry probe alignment (UX §6)', () => {
  test('shared centre line and left edge pass on the stock shell', () => {
    const alignment = measureGeometry(stockInput()).filter((m) => m.kind === 'alignment');
    expect(alignment.map((m) => m.id).sort()).toEqual(['sidebar:alignment', 'titlebar:alignment']);
    expect(alignment.every((m) => m.value === 0 && m.status === 'pass')).toBe(true);
  });

  test('an element sitting high in its bar fails alignment', () => {
    const input = stockInput();
    input.regions[0]!.elements[1] = rect('omnibar', 108, 0, 408, 27);
    const titlebar = measureGeometry(input).find((m) => m.id === 'titlebar:alignment');
    expect(titlebar?.status).toBe('fail');
    expect(titlebar?.value).toBeGreaterThan(2);
  });
});
