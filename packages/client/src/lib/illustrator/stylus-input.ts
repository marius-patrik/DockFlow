import type { StylusSample } from './drawing/part-02';

/**
 * Stylus input engine (parity §23): normalises raw Pointer Events pen
 * samples (pressure / tilt / twist, or Safari altitude/azimuth) into
 * the drawing engine's StylusSample, applies the user's pressure
 * curve, and resolves barrel-button / eraser-end mappings to actions.
 * Pure functions only — canvas binding and the preferences surface
 * consume this; nothing here touches the DOM.
 */

export type StylusButtonAction = 'eraser' | 'right-click' | 'pan' | 'eyedropper' | 'none';
export type StylusPressureCurve = 'linear' | 'soft' | 'firm' | 'custom';

export const STYLUS_BUTTON_ACTIONS: readonly { id: StylusButtonAction; label: string }[] = [
  { id: 'eraser', label: 'Eraser (temporary)' },
  { id: 'right-click', label: 'Right-click / context menu' },
  { id: 'pan', label: 'Pan view (temporary Hand)' },
  { id: 'eyedropper', label: 'Eyedropper (temporary)' },
  { id: 'none', label: 'No action' },
];

export interface StylusPreferences {
  /** First barrel (side) button mapping. */
  barrelButton: StylusButtonAction;
  /** Second barrel button, on pens that have one. */
  secondBarrelButton: StylusButtonAction;
  /** Flipped pen end acts as eraser when true, as the current tool when false. */
  eraserEnd: boolean;
  pressureEnabled: boolean;
  pressureCurve: StylusPressureCurve;
  /** Exponent for the custom curve, clamped 0.2–3. */
  pressureExponent: number;
  /** Raw pressure at/below this reads as 0 (hover jitter guard), 0–0.5. */
  pressureFloor: number;
  /** Raw pressure at/above this reads as 1, 0.5–1. */
  pressureCeiling: number;
  tiltEnabled: boolean;
  rotationEnabled: boolean;
  /** Exponential smoothing of pressure/tilt across coalesced samples, 0–0.9. */
  smoothing: number;
}

export function defaultStylusPreferences(): StylusPreferences {
  return {
    barrelButton: 'right-click',
    secondBarrelButton: 'eyedropper',
    eraserEnd: true,
    pressureEnabled: true,
    pressureCurve: 'linear',
    pressureExponent: 1,
    pressureFloor: 0,
    pressureCeiling: 1,
    tiltEnabled: true,
    rotationEnabled: true,
    smoothing: 0,
  };
}

const BUTTON_ACTIONS = new Set<string>(STYLUS_BUTTON_ACTIONS.map((a) => a.id));
const CURVES = new Set<string>(['linear', 'soft', 'firm', 'custom']);

const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/**
 * Normalise untrusted preference data fail-closed: unknown keys and
 * invalid values are reported by name in `issues`, never silently
 * dropped, and every field falls back to its default.
 */
export function normalizeStylusPreferences(input: unknown): {
  preferences: StylusPreferences;
  issues: string[];
} {
  const defaults = defaultStylusPreferences();
  const issues: string[] = [];
  if (input === undefined || input === null) return { preferences: defaults, issues };
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { preferences: defaults, issues: ['stylus preferences: not an object, defaults used'] };
  }
  const raw = input as Record<string, unknown>;
  const out: StylusPreferences = { ...defaults };
  for (const key of Object.keys(raw)) {
    if (!(key in defaults)) issues.push(`stylus preferences: unknown key "${key}" ignored`);
  }
  const action = (key: 'barrelButton' | 'secondBarrelButton') => {
    const value = raw[key];
    if (value === undefined) return;
    if (typeof value === 'string' && BUTTON_ACTIONS.has(value)) {
      out[key] = value as StylusButtonAction;
    } else {
      issues.push(`stylus preferences: ${key} "${String(value)}" is not a button action`);
    }
  };
  action('barrelButton');
  action('secondBarrelButton');
  const bool = (key: 'eraserEnd' | 'pressureEnabled' | 'tiltEnabled' | 'rotationEnabled') => {
    const value = raw[key];
    if (value === undefined) return;
    if (typeof value === 'boolean') out[key] = value;
    else issues.push(`stylus preferences: ${key} must be a boolean`);
  };
  bool('eraserEnd');
  bool('pressureEnabled');
  bool('tiltEnabled');
  bool('rotationEnabled');
  if (raw.pressureCurve !== undefined) {
    if (typeof raw.pressureCurve === 'string' && CURVES.has(raw.pressureCurve)) {
      out.pressureCurve = raw.pressureCurve as StylusPressureCurve;
    } else {
      issues.push(
        `stylus preferences: pressureCurve "${String(raw.pressureCurve)}" is not a curve`,
      );
    }
  }
  const num = (
    key: 'pressureExponent' | 'pressureFloor' | 'pressureCeiling' | 'smoothing',
    min: number,
    max: number,
  ) => {
    const value = raw[key];
    if (value === undefined) return;
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = clamp(value, min, max);
    else issues.push(`stylus preferences: ${key} must be a number`);
  };
  num('pressureExponent', 0.2, 3);
  num('pressureFloor', 0, 0.5);
  num('pressureCeiling', 0.5, 1);
  num('smoothing', 0, 0.9);
  if (out.pressureCeiling <= out.pressureFloor) {
    issues.push('stylus preferences: pressureCeiling must exceed pressureFloor, defaults used');
    out.pressureFloor = defaults.pressureFloor;
    out.pressureCeiling = defaults.pressureCeiling;
  }
  return { preferences: out, issues };
}

/** Raw pen fields as delivered by Pointer Events (all optional). */
export interface RawStylusEvent {
  pointerType?: string | undefined;
  pressure?: number | undefined;
  tangentialPressure?: number | undefined;
  tiltX?: number | undefined;
  tiltY?: number | undefined;
  twist?: number | undefined;
  /** Safari: radians from the surface plane, π/2 = perpendicular. */
  altitudeAngle?: number | undefined;
  /** Safari: radians in the surface plane. */
  azimuthAngle?: number | undefined;
  /** Buttons bitmask: 1 tip, 2 barrel/right, 4 middle, 8 back, 16 forward, 32 eraser. */
  buttons?: number | undefined;
  button?: number | undefined;
}

export interface NormalizedStylusSample {
  isStylus: boolean;
  /** Tip in contact (or eraser end down). */
  contact: boolean;
  /** Pen tracked above the surface with no button down. */
  hovering: boolean;
  rawPressure: number;
  /** Curve/floor/ceiling-applied pressure, 0–1. */
  pressure: number;
  tiltX: number;
  tiltY: number;
  /** Combined tilt from perpendicular, degrees 0–90. */
  tiltMagnitude: number;
  /** Direction the pen leans, degrees clockwise from +x, 0 when upright. */
  tiltAzimuth: number;
  /** Barrel rotation (twist), degrees 0–359. */
  rotation: number;
  barrelPressed: boolean;
  secondBarrelPressed: boolean;
  eraserEndDown: boolean;
  /** Drawing-engine sample (pressure/tilt/rotation), honouring the enable prefs. */
  sample: StylusSample;
}

const CURVE_EXPONENTS: Record<Exclude<StylusPressureCurve, 'custom'>, number> = {
  linear: 1,
  soft: 0.6,
  firm: 1.6,
};

/** Apply floor/ceiling remap then the pressure curve. Pure, 0–1 in and out. */
export function applyPressureCurve(rawPressure: number, prefs: StylusPreferences): number {
  const raw = clamp(rawPressure, 0, 1);
  if (!prefs.pressureEnabled) return raw > 0 ? 0.5 : 0;
  const span = prefs.pressureCeiling - prefs.pressureFloor;
  const remapped = span > 0 ? clamp((raw - prefs.pressureFloor) / span, 0, 1) : raw;
  const exponent =
    prefs.pressureCurve === 'custom'
      ? prefs.pressureExponent
      : CURVE_EXPONENTS[prefs.pressureCurve];
  return clamp(remapped ** exponent, 0, 1);
}

/**
 * Tilt from Safari altitude/azimuth when tiltX/tiltY are absent.
 * Upright (altitude π/2) reads 0/0; leaning 45° reads magnitude 45.
 */
export function tiltFromAltitudeAzimuth(
  altitudeAngle: number,
  azimuthAngle: number,
): { tiltX: number; tiltY: number } {
  const altitude = clamp(altitudeAngle, 0.01, Math.PI / 2);
  const lean = Math.tan(Math.PI / 2 - altitude);
  const toDeg = 180 / Math.PI;
  return {
    tiltX: clamp(Math.atan(Math.sin(azimuthAngle) * lean) * toDeg, -90, 90),
    tiltY: clamp(Math.atan(-Math.cos(azimuthAngle) * lean) * toDeg, -90, 90),
  };
}

export function normalizeStylusSample(
  raw: RawStylusEvent,
  prefs: StylusPreferences = defaultStylusPreferences(),
): NormalizedStylusSample {
  const isStylus = raw.pointerType === 'pen';
  const buttons = typeof raw.buttons === 'number' && Number.isFinite(raw.buttons) ? raw.buttons : 0;
  const tipDown = (buttons & 1) !== 0;
  const barrelPressed = (buttons & 2) !== 0;
  const secondBarrelPressed = (buttons & 16) !== 0 || (buttons & 8) !== 0;
  const eraserEndDown = (buttons & 32) !== 0 || raw.button === 5;
  const rawPressure = clamp(raw.pressure ?? (tipDown || eraserEndDown ? 0.5 : 0), 0, 1);
  const pressure = applyPressureCurve(rawPressure, prefs);

  let tiltX = clamp(raw.tiltX ?? 0, -90, 90);
  let tiltY = clamp(raw.tiltY ?? 0, -90, 90);
  if (
    raw.tiltX === undefined &&
    raw.tiltY === undefined &&
    raw.altitudeAngle !== undefined &&
    raw.azimuthAngle !== undefined
  ) {
    ({ tiltX, tiltY } = tiltFromAltitudeAzimuth(raw.altitudeAngle, raw.azimuthAngle));
  }
  const tiltMagnitude = clamp(Math.hypot(tiltX, tiltY), 0, 90);
  const tiltAzimuth =
    tiltMagnitude === 0 ? 0 : ((Math.atan2(tiltY, tiltX) * 180) / Math.PI + 360) % 360;
  const rotation = (((raw.twist ?? 0) % 360) + 360) % 360;
  const contact = tipDown || eraserEndDown || rawPressure > 0;

  return {
    isStylus,
    contact,
    hovering: isStylus && !contact && buttons === 0,
    rawPressure,
    pressure,
    tiltX,
    tiltY,
    tiltMagnitude,
    tiltAzimuth,
    rotation,
    barrelPressed,
    secondBarrelPressed,
    eraserEndDown,
    sample: {
      pressure,
      tiltX: prefs.tiltEnabled ? tiltX : 0,
      tiltY: prefs.tiltEnabled ? tiltY : 0,
      rotation: prefs.rotationEnabled ? rotation : 0,
    },
  };
}

export type StylusResolvedAction =
  'draw' | 'erase' | 'context-menu' | 'pan' | 'eyedropper' | 'hover' | 'none';

export interface StylusActionResolution {
  action: StylusResolvedAction;
  /** Temporary tool override while the button/end is held, if any. */
  temporaryTool: 'eraser' | 'hand' | 'eyedropper' | null;
  /** True when the native context menu must not also fire. */
  suppressContextMenu: boolean;
  reason: string;
}

const ACTION_RESOLUTION: Record<
  StylusButtonAction,
  { action: StylusResolvedAction; temporaryTool: StylusActionResolution['temporaryTool'] }
> = {
  eraser: { action: 'erase', temporaryTool: 'eraser' },
  'right-click': { action: 'context-menu', temporaryTool: null },
  pan: { action: 'pan', temporaryTool: 'hand' },
  eyedropper: { action: 'eyedropper', temporaryTool: 'eyedropper' },
  none: { action: 'none', temporaryTool: null },
};

/**
 * Resolve what a pen sample means under the mappings. Priority:
 * eraser end > second barrel > barrel > tip. A barrel mapped to
 * right-click opens the context menu exactly once (native menu
 * suppressed); every other mapping suppresses it too, so a barrel
 * press never both erases/pans and pops a menu.
 */
export function resolveStylusAction(
  sample: NormalizedStylusSample,
  prefs: StylusPreferences = defaultStylusPreferences(),
): StylusActionResolution {
  if (!sample.isStylus) {
    return {
      action: sample.contact ? 'draw' : 'hover',
      temporaryTool: null,
      suppressContextMenu: false,
      reason: 'not a pen pointer',
    };
  }
  if (sample.eraserEndDown && prefs.eraserEnd) {
    return {
      action: 'erase',
      temporaryTool: 'eraser',
      suppressContextMenu: true,
      reason: 'eraser end down',
    };
  }
  const mapped = sample.secondBarrelPressed
    ? { mapping: prefs.secondBarrelButton, which: 'second barrel button' }
    : sample.barrelPressed
      ? { mapping: prefs.barrelButton, which: 'barrel button' }
      : null;
  if (mapped && mapped.mapping !== 'none') {
    const resolved = ACTION_RESOLUTION[mapped.mapping];
    return {
      action: resolved.action,
      temporaryTool: resolved.temporaryTool,
      suppressContextMenu: true,
      reason: `${mapped.which} mapped to ${mapped.mapping}`,
    };
  }
  if (sample.contact) {
    return {
      action: 'draw',
      temporaryTool: null,
      suppressContextMenu: sample.barrelPressed || sample.secondBarrelPressed,
      reason: mapped ? `${mapped.which} mapped to none, tip draws` : 'tip in contact',
    };
  }
  return {
    action: 'hover',
    temporaryTool: null,
    suppressContextMenu: false,
    reason: 'pen hovering',
  };
}

/**
 * Exponential smoothing across a coalesced sample stream (pressure
 * and tilt); rotation passes through so nib angle never lags. The
 * first sample is returned unchanged; smoothing 0 is identity.
 */
export function smoothStylusSamples(
  samples: NormalizedStylusSample[],
  prefs: StylusPreferences = defaultStylusPreferences(),
): NormalizedStylusSample[] {
  const alpha = 1 - clamp(prefs.smoothing, 0, 0.9);
  let prev: NormalizedStylusSample | undefined;
  return samples.map((sample) => {
    if (!prev || alpha >= 1) {
      prev = sample;
      return sample;
    }
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const smoothed: NormalizedStylusSample = {
      ...sample,
      pressure: mix(prev.pressure, sample.pressure),
      tiltX: mix(prev.tiltX, sample.tiltX),
      tiltY: mix(prev.tiltY, sample.tiltY),
    };
    smoothed.tiltMagnitude = clamp(Math.hypot(smoothed.tiltX, smoothed.tiltY), 0, 90);
    smoothed.sample = {
      ...sample.sample,
      pressure: smoothed.pressure,
      tiltX: prefs.tiltEnabled ? smoothed.tiltX : 0,
      tiltY: prefs.tiltEnabled ? smoothed.tiltY : 0,
    };
    prev = smoothed;
    return smoothed;
  });
}
