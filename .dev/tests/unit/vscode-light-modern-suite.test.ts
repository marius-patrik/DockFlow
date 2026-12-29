import { describe, expect, test } from 'bun:test';
import { VSCODE_COLOR_MAP } from '../../../packages/client/src/lib/vscode-color-map';
import {
  auditLightModernSurfaces,
  contrastRatio,
  parseCssColor,
  relativeLuminance,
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
