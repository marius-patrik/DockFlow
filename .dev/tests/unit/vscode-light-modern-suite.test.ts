import { describe, expect, test } from 'bun:test';
import { VSCODE_COLOR_MAP } from '../../../packages/client/src/lib/vscode-color-map';
import {
  auditLightModernSurfaces,
  contrastRatio,
  diffScreenshots,
  parseCssColor,
  relativeLuminance,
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
