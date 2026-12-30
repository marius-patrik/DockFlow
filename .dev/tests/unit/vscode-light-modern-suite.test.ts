import { describe, expect, test } from 'bun:test';
import { VSCODE_COLOR_MAP } from '../../../packages/client/src/lib/vscode-color-map';
import {
  auditLightModernSurfaces,
  auditWorkbenchGeometry,
  auditWorkbenchTypography,
  contrastRatio,
  diffScreenshots,
  parseCssColor,
  relativeLuminance,
  sampleFrameColors,
  type ScreenshotFrame,
} from '../../../packages/client/src/lib/vscode-light-modern-suite';

const varsFor = (values: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [VSCODE_COLOR_MAP[key] ?? key, value]),
  );

const lightModern = varsFor({
  'editor.background': '#ffffff',
  'editor.foreground': '#3b3b3b',
  'sideBar.background': '#f8f8f8',
  'sideBar.foreground': '#3b3b3b',
  'activityBar.background': '#f8f8f8',
  'activityBar.foreground': '#3b3b3b',
  'statusBar.background': '#f8f8f8',
  'statusBar.foreground': '#3b3b3b',
  'titleBar.activeBackground': '#f8f8f8',
  'titleBar.activeForeground': '#3b3b3b',
  'panel.background': '#f8f8f8',
  'panelTitle.activeForeground': '#3b3b3b',
  'tab.activeBackground': '#ffffff',
  'tab.activeForeground': '#3b3b3b',
  'tab.inactiveBackground': '#f8f8f8',
  'tab.inactiveForeground': '#616161',
});

describe('Light Modern visual suite (PLAN 82)', () => {
  test('colour parsing: hex short/long/alpha and rgb()', () => {
    expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor('#3b3b3b')).toEqual({ r: 59, g: 59, b: 59, a: 1 });
    expect(parseCssColor('#00000080')?.a).toBeCloseTo(0.5, 2);
    expect(parseCssColor('rgba(59, 59, 59, 0.5)')).toEqual({ r: 59, g: 59, b: 59, a: 0.5 });
    expect(parseCssColor('rebeccapurple')).toBeNull();
    expect(parseCssColor('#12')).toBeNull();
  });

  test('luminance and contrast anchors', () => {
    const white = parseCssColor('#ffffff');
    const black = parseCssColor('#000000');
    if (!white || !black) throw new Error('anchors must parse');
    expect(relativeLuminance(white)).toBeCloseTo(1, 5);
    expect(relativeLuminance(black)).toBeCloseTo(0, 5);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 1);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
  });

  test('Light Modern surfaces pass the audit', () => {
    const audit = auditLightModernSurfaces(lightModern);
    expect(audit.failures).toEqual([]);
    expect(audit.ok).toBe(true);
    expect(audit.checked).toBe(8);
    expect(audit.surfaces[0]).toMatchObject({
      backgroundKey: 'editor.background',
      background: '#ffffff',
    });
    expect(audit.surfaces[0]?.contrast).toBeGreaterThan(10);
  });

  test('dark surfaces, low contrast and exact mismatch are named', () => {
    const dark = {
      ...lightModern,
      ...varsFor({
        'editor.background': '#1f1f1f',
        'editor.foreground': '#cccccc',
        'sideBar.background': '#f8f8f8',
        'sideBar.foreground': '#e8e8e8',
      }),
    };
    const audit = auditLightModernSurfaces(dark);
    expect(audit.ok).toBe(false);
    expect(audit.failures.map((failure) => `${failure.surface}:${failure.code}`)).toContain(
      'editor:dark-surface',
    );
    expect(audit.failures.map((failure) => `${failure.surface}:${failure.code}`)).toContain(
      'editor:exact-mismatch',
    );
    expect(audit.failures.map((failure) => `${failure.surface}:${failure.code}`)).toContain(
      'sideBar:low-contrast',
    );
  });

  test('missing and unparseable values fail by name, never skip', () => {
    const audit = auditLightModernSurfaces({
      ...lightModern,
      [VSCODE_COLOR_MAP['panel.background'] ?? '']: 'not-a-colour',
    });
    expect(audit.failures.map((failure) => failure.code)).toContain('unparseable-color');
    const empty = auditLightModernSurfaces({});
    expect(empty.ok).toBe(false);
    expect(empty.failures).toHaveLength(8);
    expect(empty.failures.every((failure) => failure.code === 'missing-var')).toBe(true);
  });
});

describe('screenshot diff (PLAN 82)', () => {
  const frame = (width: number, height: number, fill: number): ScreenshotFrame => ({
    width,
    height,
    data: new Array(width * height * 4).fill(fill),
  });

  test('identical frames pass with no bounds or worst tile', () => {
    const diff = diffScreenshots(frame(8, 8, 255), frame(8, 8, 255));
    expect(diff).toMatchObject({
      ok: true,
      error: null,
      changedPixels: 0,
      bounds: null,
      worstTile: null,
    });
  });

  test('changed region is measured, bounded and tiled', () => {
    const actual = frame(8, 8, 255);
    const data = Array.from(actual.data);
    // One black pixel at (7,7): bottom-right tile of a 4x4 grid.
    const offset = (7 * 8 + 7) * 4;
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
    const diff = diffScreenshots(frame(8, 8, 255), { width: 8, height: 8, data });
    expect(diff.changedPixels).toBe(1);
    expect(diff.changedRatio).toBeCloseTo(1 / 64, 6);
    expect(diff.maxDelta).toBe(255);
    expect(diff.bounds).toEqual({ minX: 7, minY: 7, maxX: 7, maxY: 7 });
    expect(diff.worstTile).toMatchObject({ column: 3, row: 3 });
    expect(diff.ok).toBe(false);
    expect(
      diffScreenshots(frame(8, 8, 255), { width: 8, height: 8, data }, { maxChangedRatio: 0.1 }).ok,
    ).toBe(true);
  });

  test('tolerance absorbs antialiasing noise, thresholds are parameters', () => {
    const diff = diffScreenshots(frame(4, 4, 250), frame(4, 4, 255));
    expect(diff.changedPixels).toBe(0);
    expect(
      diffScreenshots(frame(4, 4, 250), frame(4, 4, 255), { channelTolerance: 0 }).changedPixels,
    ).toBe(16);
  });

  test('mismatched, truncated and empty frames refuse by name', () => {
    expect(diffScreenshots(frame(8, 8, 0), frame(4, 8, 0)).error).toBe('dimension-mismatch');
    expect(diffScreenshots({ width: 8, height: 8, data: [0, 0, 0] }, frame(8, 8, 0)).error).toBe(
      'truncated-frame',
    );
    expect(diffScreenshots(frame(0, 0, 0), frame(0, 0, 0)).error).toBe('empty-frame');
    expect(diffScreenshots(frame(8, 8, 0), frame(4, 8, 0)).ok).toBe(false);
  });
});


describe('workbench geometry + typography (§26)', () => {
  test('exact VS Code geometry passes with zero deltas', () => {
    const audit = auditWorkbenchGeometry({
      activityBarWidth: 48,
      sideBarWidth: 300,
      tabBarHeight: 35,
      statusBarHeight: 22,
      treeRowHeight: 22,
    });
    expect(audit.ok).toBe(true);
    expect(audit.checked).toBe(5);
    expect(audit.failures).toEqual([]);
    expect(audit.metrics.map((metric) => metric.delta)).toEqual([0, 0, 0, 0, 0]);
  });

  test('mismatch and missing measurements are named with expected/actual', () => {
    const audit = auditWorkbenchGeometry({ activityBarWidth: 56, sideBarWidth: 300 });
    expect(audit.ok).toBe(false);
    expect(audit.failures.map((failure) => `${failure.metric}:${failure.code}`)).toEqual([
      'activityBarWidth:metric-mismatch',
      'tabBarHeight:missing-measurement',
      'statusBarHeight:missing-measurement',
      'treeRowHeight:missing-measurement',
    ]);
    expect(audit.failures[0]).toMatchObject({ expected: 48, actual: 56 });
    expect(audit.metrics[1]).toEqual({
      metric: 'sideBarWidth',
      expected: 300,
      actual: 300,
      delta: 0,
    });
  });

  test('tolerance and expected overrides are parameters (customised shell)', () => {
    const measured = {
      activityBarWidth: 49,
      sideBarWidth: 320,
      tabBarHeight: 35,
      statusBarHeight: 22,
      treeRowHeight: 22,
      titleBarHeight: 35,
    };
    expect(auditWorkbenchGeometry(measured, { tolerancePx: 1 }).failures).toEqual([
      expect.objectContaining({ metric: 'sideBarWidth', code: 'metric-mismatch' }),
    ]);
    const custom = auditWorkbenchGeometry(measured, {
      tolerancePx: 1,
      expected: { sideBarWidth: 320, titleBarHeight: 35 },
    });
    expect(custom.ok).toBe(true);
    expect(custom.checked).toBe(6);
  });

  test('typography: 13px workbench, 14px editor, 11px sidebar title', () => {
    const audit = auditWorkbenchTypography({
      workbenchFontSize: 13,
      editorFontSize: 14,
      sideBarTitleFontSize: 11,
    });
    expect(audit).toMatchObject({ ok: true, checked: 3, failures: [] });
    const off = auditWorkbenchTypography({
      workbenchFontSize: 14,
      editorFontSize: 14,
      sideBarTitleFontSize: 11,
    });
    expect(off.failures).toEqual([
      expect.objectContaining({
        metric: 'workbenchFontSize',
        code: 'metric-mismatch',
        expected: 13,
        actual: 14,
      }),
    ]);
  });
});

describe('frame colour sampling (§26, 0 delta)', () => {
  const frameWith = (pixels: Record<string, [number, number, number, number]>): ScreenshotFrame => {
    const data = new Array(4 * 4 * 4).fill(255);
    for (const [point, rgba] of Object.entries(pixels)) {
      const [x, y] = point.split(',').map(Number);
      const offset = ((y ?? 0) * 4 + (x ?? 0)) * 4;
      data[offset] = rgba[0];
      data[offset + 1] = rgba[1];
      data[offset + 2] = rgba[2];
      data[offset + 3] = rgba[3];
    }
    return { width: 4, height: 4, data };
  };

  test('exact theme hex at sampled points passes at 0 delta', () => {
    const frame = frameWith({ '0,0': [248, 248, 248, 255], '3,3': [255, 255, 255, 255] });
    const audit = sampleFrameColors(frame, [
      { name: 'activityBar.background', x: 0, y: 0, expected: '#f8f8f8' },
      { name: 'editor.background', x: 3, y: 3, expected: '#ffffff' },
    ]);
    expect(audit.ok).toBe(true);
    expect(audit.checked).toBe(2);
    expect(audit.samples).toEqual([
      {
        name: 'activityBar.background',
        x: 0,
        y: 0,
        expected: '#f8f8f8',
        actual: '#f8f8f8',
        delta: 0,
      },
      { name: 'editor.background', x: 3, y: 3, expected: '#ffffff', actual: '#ffffff', delta: 0 },
    ]);
  });

  test('one-step-off colour fails at 0 delta and passes widened', () => {
    const frame = frameWith({ '1,1': [247, 248, 248, 255] });
    const samples = [{ name: 'sideBar.background', x: 1, y: 1, expected: '#f8f8f8' }];
    const strict = sampleFrameColors(frame, samples);
    expect(strict.ok).toBe(false);
    expect(strict.failures).toEqual([
      expect.objectContaining({
        name: 'sideBar.background',
        code: 'color-mismatch',
        actual: '#f7f8f8',
        delta: 1,
      }),
    ]);
    expect(sampleFrameColors(frame, samples, { maxDelta: 1 }).ok).toBe(true);
  });

  test('alpha is sampled: transparent pixel mismatches opaque hex', () => {
    const frame = frameWith({ '2,2': [255, 255, 255, 0] });
    const audit = sampleFrameColors(frame, [
      { name: 'editor.background', x: 2, y: 2, expected: '#ffffff' },
    ]);
    expect(audit.failures).toEqual([
      expect.objectContaining({ code: 'color-mismatch', actual: '#ffffff00', delta: 255 }),
    ]);
  });

  test('unsampleable points refuse by name', () => {
    const frame = frameWith({});
    const audit = sampleFrameColors(frame, [
      { name: 'outside', x: 4, y: 0, expected: '#ffffff' },
      { name: 'fractional', x: 0.5, y: 0, expected: '#ffffff' },
      { name: 'bad-hex', x: 0, y: 0, expected: 'not-a-colour' },
    ]);
    expect(audit.ok).toBe(false);
    expect(audit.failures.map((failure) => `${failure.name}:${failure.code}`)).toEqual([
      'outside:out-of-bounds',
      'fractional:invalid-coordinate',
      'bad-hex:unparseable-expected',
    ]);
    expect(
      sampleFrameColors({ width: 4, height: 4, data: [0, 0, 0] }, [
        { name: 'truncated', x: 0, y: 0, expected: '#000000' },
      ]).failures.map((failure) => failure.code),
    ).toEqual(['truncated-frame']);
    expect(
      sampleFrameColors({ width: 0, height: 0, data: [] }, [
        { name: 'empty', x: 0, y: 0, expected: '#000000' },
      ]).failures.map((failure) => failure.code),
    ).toEqual(['empty-frame']);
  });
});
