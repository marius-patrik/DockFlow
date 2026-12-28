/** Part 2 of 2 — split from ../input.ts; entry re-exports all parts. */
import type { BlenderSceneDocument } from '../scene-types';
import type { NumericExpressionResult } from './part-01';
import {
  clamp,
  displayChord,
  FUNCTIONS,
  INPUT_CATALOGUE,
  inputConflicts,
  normalizeHex,
  normalizeInput,
  resolveChord,
  searchBindings,
  UNIT_FACTORS,
} from './part-01';

/** Safe recursive-descent evaluator for numeric fields: arithmetic,
 * ^ power, whitelisted functions, pi/e, length/angle units, and the
 * driver `#` prefix. Never eval; throws with a plain reason. */
export function evaluateNumericExpression(source: string): NumericExpressionResult {
  let text = source.trim();
  const isDriver = text.startsWith('#');
  if (isDriver) text = text.slice(1).trim();
  if (!text || text.length > 200) throw new Error('Empty numeric expression');
  let unit = '';
  let trailingFactor = 1;
  const unitMatch = /\s(mm|cm|km|in|ft|deg|rad|m)\s*$/.exec(text);
  if (unitMatch && /[)\d]$/.test(text.slice(0, unitMatch.index).trimEnd())) {
    unit = unitMatch[1] ?? '';
    trailingFactor = UNIT_FACTORS[unit] ?? 1;
    text = text.slice(0, unitMatch.index).trim();
  }
  let pos = 0;
  const peek = () => text[pos] ?? '';
  const skipSpace = () => {
    while (text[pos] === ' ') pos += 1;
  };
  const parseExpression = (): number => {
    let value = parseTerm();
    for (;;) {
      skipSpace();
      if (peek() === '+') {
        pos += 1;
        value += parseTerm();
      } else if (peek() === '-') {
        pos += 1;
        value -= parseTerm();
      } else return value;
    }
  };
  const parseTerm = (): number => {
    let value = parsePower();
    for (;;) {
      skipSpace();
      if (peek() === '*') {
        pos += 1;
        value *= parsePower();
      } else if (peek() === '/') {
        pos += 1;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Division by zero');
        value /= divisor;
      } else if (peek() === '%') {
        pos += 1;
        value %= parsePower();
      } else return value;
    }
  };
  const parsePower = (): number => {
    const base = parseUnary();
    skipSpace();
    if (peek() === '^') {
      pos += 1;
      return base ** parsePower();
    }
    return base;
  };
  const parseUnary = (): number => {
    skipSpace();
    if (peek() === '-') {
      pos += 1;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos += 1;
      return parseUnary();
    }
    return parseAtom();
  };
  const parseAtom = (): number => {
    skipSpace();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpression();
      skipSpace();
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return value;
    }
    const numberMatch = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(text.slice(pos));
    if (numberMatch) {
      pos += numberMatch[0].length;
      const inlineUnit = /^(mm|cm|km|in|ft|deg|rad|m)\b/.exec(text.slice(pos));
      if (inlineUnit) {
        pos += inlineUnit[0].length;
        if (!unit) unit = inlineUnit[1] ?? '';
        return Number(numberMatch[0]) * (UNIT_FACTORS[inlineUnit[1] ?? ''] ?? 1);
      }
      return Number(numberMatch[0]);
    }
    const nameMatch = /^[a-z]+/i.exec(text.slice(pos));
    if (nameMatch) {
      const name = nameMatch[0].toLowerCase();
      pos += nameMatch[0].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      const fn = FUNCTIONS[name];
      if (!fn) throw new Error(`Unknown name in expression: ${name}`);
      skipSpace();
      if (peek() !== '(') throw new Error(`Function ${name} needs parentheses`);
      pos += 1;
      const args: number[] = [parseExpression()];
      skipSpace();
      while (peek() === ',') {
        pos += 1;
        args.push(parseExpression());
        skipSpace();
      }
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return fn(...args);
    }
    throw new Error(`Unexpected character in expression: ${peek() || 'end'}`);
  };
  const value = parseExpression() * trailingFactor;
  skipSpace();
  if (pos < text.length) throw new Error(`Trailing input in expression: ${text.slice(pos)}`);
  if (!Number.isFinite(value)) throw new Error('Expression result is not finite');
  return { value, isDriver, unit };
}

/** Drag-scrub a number field: shift = precision (0.1×), ctrl = step
 * snapping. Backspace reset is `resetScrubValue`. */
export function scrubValue(
  start: number,
  deltaPx: number,
  options: { shift?: boolean; ctrl?: boolean; step?: number; perPixel?: number } = {},
): number {
  const perPixel = options.perPixel ?? 0.01;
  const scale = options.shift ? 0.1 : 1;
  let value = start + deltaPx * perPixel * scale;
  if (options.ctrl) {
    const step = options.step ?? 0.1;
    value = Math.round(value / step) * step;
  }
  return Math.round(value * 1e10) / 1e10;
}

export const resetScrubValue = (defaultValue: number): number => defaultValue;

/* Colour fields ----------------------------------------------------- */

export interface ColorReadout {
  hex: string;
  rgb: [number, number, number];
  hsv: [number, number, number];
  hsl: [number, number, number];
  linear: [number, number, number];
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex) || '#000000';
  return [
    Number.parseInt(normalized.slice(1, 3), 16) / 255,
    Number.parseInt(normalized.slice(3, 5), 16) / 255,
    Number.parseInt(normalized.slice(5, 7), 16) / 255,
  ];
}

export function rgbToHex(rgb: [number, number, number]): string {
  const channel = (value: number) =>
    Math.round(clamp(value, 0, 1, 0) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${rgb.map(channel).join('')}`;
}

export const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export function colorReadout(hex: string, gammaAware: boolean): ColorReadout {
  const rgb = hexToRgb(hex);
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;
  const saturationHsv = max === 0 ? 0 : delta / max;
  const lightness = (max + min) / 2;
  const saturationHsl = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1) || 1);
  const linear = rgb.map(srgbToLinear) as [number, number, number];
  return {
    hex: normalizeHex(hex) || '#000000',
    rgb,
    hsv: [hue, saturationHsv, max],
    hsl: [hue, saturationHsl, lightness],
    linear: gammaAware ? linear : rgb,
  };
}

export function hsvToHex(hue: number, saturation: number, value: number): string {
  const h = ((hue % 360) + 360) % 360;
  const c = value * saturation;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = value - c;
  const sector: [number, number, number] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return rgbToHex([sector[0] + m, sector[1] + m, sector[2] + m]);
}

/** Readout for panel + inputEvaluate. */
export function inputReadout(
  document: BlenderSceneDocument,
  options: {
    query?: string | undefined;
    chord?: string | undefined;
    context?: string | undefined;
    expression?: string | undefined;
  } = {},
) {
  const state = normalizeInput(document);
  const context = options.context ?? 'global';
  let numeric: NumericExpressionResult | { error: string } | null = null;
  if (options.expression) {
    try {
      numeric = evaluateNumericExpression(options.expression);
    } catch (error) {
      numeric = { error: error instanceof Error ? error.message : 'Expression failed' };
    }
  }
  return {
    preset: state.preset,
    bindingCount: state.bindings.length,
    enabledCount: state.bindings.filter((binding) => binding.enabled).length,
    contexts: INPUT_CATALOGUE.contexts,
    search: searchBindings(state, options.query ?? '')
      .slice(0, 64)
      .map((binding) => ({
        ...binding,
        display: displayChord(binding.chord, state.preferences.shortcutOs),
      })),
    resolved: options.chord ? resolveChord(state, options.chord, context, true) : null,
    resolvedUnfocused: options.chord ? resolveChord(state, options.chord, context, false) : null,
    conflicts: inputConflicts(state),
    modalKeymaps: state.modalKeymaps,
    preferences: state.preferences,
    numeric,
    color: colorReadout(state.eyedropperSample, state.gammaAwareDisplay),
    palette: state.palette,
  };
}
