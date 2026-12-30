import {
  describe,
  expect,
  test,
} from 'bun:test';
import { stylusNibFactor } from '../../../plugins/vector/functions/illustrator/drawing';
import {
  applyPressureCurve,
  defaultStylusPreferences,
  normalizeStylusPreferences,
  normalizeStylusSample,
  resolveStylusAction,
  smoothStylusSamples,
  tiltFromAltitudeAzimuth,
} from '../../../plugins/vector/functions/illustrator/stylus-input';
const pen = (extra: Record<string, unknown> = {}) => ({ pointerType: 'pen', ...extra });

describe('stylus preferences (§23)', () => {
  test('defaults: barrel right-click, eraser end on, linear pressure', () => {
    const prefs = defaultStylusPreferences();
    expect(prefs.barrelButton).toBe('right-click');
    expect(prefs.eraserEnd).toBe(true);
    expect(prefs.pressureCurve).toBe('linear');
  });

  test('normalisation clamps ranges and reports junk by name', () => {
    const { preferences, issues } = normalizeStylusPreferences({
      barrelButton: 'eraser',
      secondBarrelButton: 'laser',
      pressureExponent: 99,
      smoothing: -1,
      bogusKey: true,
      tiltEnabled: 'yes',
    });
    expect(preferences.barrelButton).toBe('eraser');
    expect(preferences.secondBarrelButton).toBe('eyedropper');
    expect(preferences.pressureExponent).toBe(3);
    expect(preferences.smoothing).toBe(0);
    expect(preferences.tiltEnabled).toBe(true);
    expect(issues.join('\n')).toContain('secondBarrelButton "laser"');
    expect(issues.join('\n')).toContain('unknown key "bogusKey"');
    expect(issues.join('\n')).toContain('tiltEnabled must be a boolean');
  });

  test('inverted pressure floor/ceiling falls back with an issue', () => {
    const { preferences, issues } = normalizeStylusPreferences({
      pressureFloor: 0.5,
      pressureCeiling: 0.5,
    });
    expect(preferences.pressureFloor).toBe(0);
    expect(preferences.pressureCeiling).toBe(1);
    expect(issues).toHaveLength(1);
  });

  test('non-object input yields defaults plus an issue; empty yields defaults clean', () => {
    expect(normalizeStylusPreferences('nope').issues).toHaveLength(1);
    expect(normalizeStylusPreferences(undefined).issues).toEqual([]);
    expect(normalizeStylusPreferences({}).preferences).toEqual(defaultStylusPreferences());
  });
});

describe('pressure curve', () => {
  test('soft reaches higher, firm lower, linear identity, endpoints fixed', () => {
    const base = defaultStylusPreferences();
    expect(applyPressureCurve(0.25, base)).toBeCloseTo(0.25);
    expect(applyPressureCurve(0.25, { ...base, pressureCurve: 'soft' })).toBeGreaterThan(0.25);
    expect(applyPressureCurve(0.25, { ...base, pressureCurve: 'firm' })).toBeLessThan(0.25);
    for (const curve of ['linear', 'soft', 'firm'] as const) {
      expect(applyPressureCurve(0, { ...base, pressureCurve: curve })).toBe(0);
      expect(applyPressureCurve(1, { ...base, pressureCurve: curve })).toBe(1);
    }
  });

  test('floor/ceiling remap and disabled pressure', () => {
    const base = { ...defaultStylusPreferences(), pressureFloor: 0.2, pressureCeiling: 0.8 };
    expect(applyPressureCurve(0.2, base)).toBe(0);
    expect(applyPressureCurve(0.5, base)).toBeCloseTo(0.5);
    expect(applyPressureCurve(0.9, base)).toBe(1);
    const off = { ...defaultStylusPreferences(), pressureEnabled: false };
    expect(applyPressureCurve(0.9, off)).toBe(0.5);
    expect(applyPressureCurve(0, off)).toBe(0);
  });

  test('curve is monotonic over the full range (property)', () => {
    const prefs = {
      ...defaultStylusPreferences(),
      pressureCurve: 'custom' as const,
      pressureExponent: 2.2,
    };
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const value = applyPressureCurve(i / 100, prefs);
      expect(value).toBeGreaterThanOrEqual(prev);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      prev = value;
    }
  });
});

describe('sample normalisation', () => {
  test('tip contact, hover, and mouse are distinguished', () => {
    const down = normalizeStylusSample(pen({ buttons: 1, pressure: 0.7 }));
    expect(down.contact).toBe(true);
    expect(down.hovering).toBe(false);
    expect(down.pressure).toBeCloseTo(0.7);
    const hover = normalizeStylusSample(pen({ buttons: 0, pressure: 0 }));
    expect(hover.hovering).toBe(true);
    expect(hover.contact).toBe(false);
    const mouse = normalizeStylusSample({ pointerType: 'mouse', buttons: 1, pressure: 0.5 });
    expect(mouse.isStylus).toBe(false);
  });

  test('tilt magnitude/azimuth and twist wrap', () => {
    const sample = normalizeStylusSample(pen({ buttons: 1, tiltX: 30, tiltY: 40, twist: 370 }));
    expect(sample.tiltMagnitude).toBeCloseTo(50);
    expect(sample.tiltAzimuth).toBeCloseTo(53.13, 1);
    expect(sample.rotation).toBe(10);
    const upright = normalizeStylusSample(pen({ buttons: 1 }));
    expect(upright.tiltAzimuth).toBe(0);
  });

  test('altitude/azimuth converts when tilt is absent; explicit tilt wins', () => {
    const upright = tiltFromAltitudeAzimuth(Math.PI / 2, 1.2);
    expect(upright.tiltX).toBeCloseTo(0);
    expect(upright.tiltY).toBeCloseTo(0);
    const lean = tiltFromAltitudeAzimuth(Math.PI / 4, 0);
    expect(Math.abs(lean.tiltY)).toBeCloseTo(45, 0);
    expect(lean.tiltX).toBeCloseTo(0);
    const sample = normalizeStylusSample(
      pen({ buttons: 1, altitudeAngle: Math.PI / 4, azimuthAngle: Math.PI / 2 }),
    );
    expect(Math.abs(sample.tiltX)).toBeCloseTo(45, 0);
    const explicit = normalizeStylusSample(
      pen({ buttons: 1, tiltX: 10, tiltY: 0, altitudeAngle: Math.PI / 4, azimuthAngle: 0 }),
    );
    expect(explicit.tiltX).toBe(10);
  });

  test('enable prefs zero the drawing sample but keep raw readings', () => {
    const prefs = { ...defaultStylusPreferences(), tiltEnabled: false, rotationEnabled: false };
    const sample = normalizeStylusSample(pen({ buttons: 1, tiltX: 20, twist: 90 }), prefs);
    expect(sample.tiltX).toBe(20);
    expect(sample.sample.tiltX).toBe(0);
    expect(sample.sample.rotation).toBe(0);
  });

  test('normalised sample drives the drawing nib factor', () => {
    const light = normalizeStylusSample(pen({ buttons: 1, pressure: 0.1 }));
    const heavy = normalizeStylusSample(pen({ buttons: 1, pressure: 1 }));
    const opts = { pressureVariation: 80 };
    expect(stylusNibFactor(opts, heavy.sample)).toBeGreaterThan(
      stylusNibFactor(opts, light.sample),
    );
  });
});

describe('button mapping resolution', () => {
  test('barrel defaults to context menu with native menu suppressed', () => {
    const resolved = resolveStylusAction(normalizeStylusSample(pen({ buttons: 2, pressure: 0 })));
    expect(resolved.action).toBe('context-menu');
    expect(resolved.suppressContextMenu).toBe(true);
    expect(resolved.temporaryTool).toBeNull();
  });

  test('barrel remapped to eraser/pan/eyedropper gives temporary tools', () => {
    const sample = normalizeStylusSample(pen({ buttons: 3, pressure: 0.5 }));
    const base = defaultStylusPreferences();
    expect(resolveStylusAction(sample, { ...base, barrelButton: 'eraser' })).toMatchObject({
      action: 'erase',
      temporaryTool: 'eraser',
      suppressContextMenu: true,
    });
    expect(resolveStylusAction(sample, { ...base, barrelButton: 'pan' }).temporaryTool).toBe(
      'hand',
    );
    expect(resolveStylusAction(sample, { ...base, barrelButton: 'eyedropper' }).temporaryTool).toBe(
      'eyedropper',
    );
  });

  test('second barrel wins over barrel; none falls through to drawing', () => {
    const both = normalizeStylusSample(pen({ buttons: 1 | 2 | 16, pressure: 0.5 }));
    expect(resolveStylusAction(both).action).toBe('eyedropper');
    const base = { ...defaultStylusPreferences(), barrelButton: 'none' as const };
    const barrelOnly = normalizeStylusSample(pen({ buttons: 3, pressure: 0.5 }));
    const resolved = resolveStylusAction(barrelOnly, base);
    expect(resolved.action).toBe('draw');
    expect(resolved.suppressContextMenu).toBe(true);
  });

  test('eraser end erases when enabled and draws when disabled', () => {
    const flipped = normalizeStylusSample(pen({ buttons: 32, pressure: 0.6 }));
    expect(flipped.eraserEndDown).toBe(true);
    expect(resolveStylusAction(flipped)).toMatchObject({
      action: 'erase',
      temporaryTool: 'eraser',
    });
    const off = { ...defaultStylusPreferences(), eraserEnd: false };
    expect(resolveStylusAction(flipped, off).action).toBe('draw');
  });

  test('hover and non-pen resolve without temporary tools', () => {
    expect(resolveStylusAction(normalizeStylusSample(pen({ buttons: 0 }))).action).toBe('hover');
    expect(
      resolveStylusAction(normalizeStylusSample({ pointerType: 'touch', buttons: 1 })).action,
    ).toBe('draw');
  });
});

describe('smoothing', () => {
  test('smoothing 0 is identity; 0.5 halves each step toward the target', () => {
    const samples = [0, 1, 1].map((pressure) =>
      normalizeStylusSample(pen({ buttons: 1, pressure })),
    );
    const base = defaultStylusPreferences();
    expect(smoothStylusSamples(samples, base).map((s) => s.pressure)).toEqual([0, 1, 1]);
    const smoothed = smoothStylusSamples(samples, { ...base, smoothing: 0.5 });
    expect(smoothed.map((s) => s.pressure)).toEqual([0, 0.5, 0.75]);
    expect(smoothed[2]?.sample.pressure).toBe(0.75);
  });
});
