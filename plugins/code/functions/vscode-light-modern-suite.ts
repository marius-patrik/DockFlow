/**
 * VS Code Light Modern visual suite, headless half (parity §17/§26,
 * PLAN 82): audit resolved theme-var values for the Light Modern
 * surfaces — every audited background must actually be light, every
 * foreground/background pair must clear a contrast floor, and the
 * core editor surface must match Light Modern's exact hex. Pure,
 * shared client/server; `diffScreenshots` below is the pixel-diff
 * half of the side-by-side suite — capturing the reference VS Code
 * frame at the same window size remains the harness's job.
 *
 * Input is the resolved colour layer (theme var name -> CSS colour),
 * the same values the shell paints with, keyed through
 * VSCODE_COLOR_MAP so the suite audits VS Code colour keys, not
 * Dockflow var names. Missing/unparseable values are named failures,
 * never skipped silently.
 */

import { VSCODE_COLOR_MAP } from '@dockflow/lib/vscode-color-map';

export interface Rgba {
  r: number;
  g: number;
  b: number;
  /** 0..1 */
  a: number;
}

/** Parse #rgb/#rgba/#rrggbb/#rrggbbaa and rgb()/rgba(); null otherwise. */
export function parseCssColor(value: string): Rgba | null {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(text);
  if (hex?.[1]) {
    const digits = hex[1];
    const expand = (part: string): number =>
      part.length === 1 ? parseInt(part + part, 16) : parseInt(part, 16);
    if (digits.length === 3 || digits.length === 4) {
      return {
        r: expand(digits[0] ?? ''),
        g: expand(digits[1] ?? ''),
        b: expand(digits[2] ?? ''),
        a: digits.length === 4 ? expand(digits[3] ?? '') / 255 : 1,
      };
    }
    if (digits.length === 6 || digits.length === 8) {
      return {
        r: expand(digits.slice(0, 2)),
        g: expand(digits.slice(2, 4)),
        b: expand(digits.slice(4, 6)),
        a: digits.length === 8 ? expand(digits.slice(6, 8)) / 255 : 1,
      };
    }
    return null;
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(
    text,
  );
  if (fn) {
    const alpha =
      fn[4] === undefined ? 1 : fn[4].endsWith('%') ? parseFloat(fn[4]) / 100 : parseFloat(fn[4]);
    return {
      r: Number(fn[1]),
      g: Number(fn[2]),
      b: Number(fn[3]),
      a: Math.min(1, Math.max(0, alpha)),
    };
  }
  return null;
}

/** WCAG relative luminance, 0 (black) .. 1 (white); alpha ignored. */
export function relativeLuminance(color: Rgba): number {
  const channel = (value: number): number => {
    const srgb = Math.min(255, Math.max(0, value)) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

/** WCAG contrast ratio, 1 .. 21. */
export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort(
    (a, b) => b - a,
  );
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

export interface LightModernSurface {
  /** VS Code colour keys for this surface's background/foreground. */
  backgroundKey: string;
  foregroundKey: string;
  /** Exact Light Modern background hex, where it is a fixed surface. */
  exactBackground?: string | undefined;
  /** Minimum foreground/background contrast (WCAG AA text = 4.5). */
  minContrast: number;
}

/**
 * Audited Light Modern surfaces. Exact hex is asserted only for the
 * editor surface (Light Modern editor.background #FFFFFF /
 * editor.foreground #3B3B3B); the chrome surfaces are asserted light
 * + readable, because their exact values ride the profile colour
 * layer and are pinned by the §29 colour-key tests.
 */
export const LIGHT_MODERN_SURFACES: LightModernSurface[] = [
  {
    backgroundKey: 'editor.background',
    foregroundKey: 'editor.foreground',
    exactBackground: '#ffffff',
    minContrast: 4.5,
  },
  { backgroundKey: 'sideBar.background', foregroundKey: 'sideBar.foreground', minContrast: 4.5 },
  {
    backgroundKey: 'activityBar.background',
    foregroundKey: 'activityBar.foreground',
    minContrast: 3,
  },
  {
    backgroundKey: 'statusBar.background',
    foregroundKey: 'statusBar.foreground',
    minContrast: 4.5,
  },
  {
    backgroundKey: 'titleBar.activeBackground',
    foregroundKey: 'titleBar.activeForeground',
    minContrast: 4.5,
  },
  {
    backgroundKey: 'panel.background',
    foregroundKey: 'panelTitle.activeForeground',
    minContrast: 3,
  },
  {
    backgroundKey: 'tab.activeBackground',
    foregroundKey: 'tab.activeForeground',
    minContrast: 4.5,
  },
  {
    backgroundKey: 'tab.inactiveBackground',
    foregroundKey: 'tab.inactiveForeground',
    minContrast: 3,
  },
];

/** A background counts as a light surface at/above this luminance. */
export const LIGHT_SURFACE_MIN_LUMINANCE = 0.6;

export interface LightModernFailure {
  surface: string;
  code: 'missing-var' | 'unparseable-color' | 'dark-surface' | 'low-contrast' | 'exact-mismatch';
  message: string;
}

export interface LightModernAudit {
  ok: boolean;
  checked: number;
  failures: LightModernFailure[];
  surfaces: Array<{
    backgroundKey: string;
    foregroundKey: string;
    background: string | null;
    foreground: string | null;
    luminance: number | null;
    contrast: number | null;
  }>;
}

const normaliseHex = (value: string): string => {
  const color = parseCssColor(value);
  if (!color) return value.trim().toLowerCase();
  const part = (channel: number): string =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(color.r)}${part(color.g)}${part(color.b)}`;
};

function auditSurface(
  surface: LightModernSurface,
  resolvedVars: Record<string, string>,
  failures: LightModernFailure[],
): LightModernAudit['surfaces'][number] {
  const surfaceName = surface.backgroundKey.replace(/\.background$/, '');
  const backgroundVar = VSCODE_COLOR_MAP[surface.backgroundKey];
  const foregroundVar = VSCODE_COLOR_MAP[surface.foregroundKey];
  const backgroundRaw = backgroundVar ? resolvedVars[backgroundVar] : undefined;
  const foregroundRaw = foregroundVar ? resolvedVars[foregroundVar] : undefined;
  const background = backgroundRaw ? parseCssColor(backgroundRaw) : null;
  const foreground = foregroundRaw ? parseCssColor(foregroundRaw) : null;
  if (backgroundRaw === undefined || foregroundRaw === undefined) {
    failures.push({
      surface: surfaceName,
      code: 'missing-var',
      message: `${surfaceName}: ${backgroundRaw === undefined ? surface.backgroundKey : surface.foregroundKey} has no resolved value`,
    });
  } else if (!background || !foreground) {
    failures.push({
      surface: surfaceName,
      code: 'unparseable-color',
      message: `${surfaceName}: unparseable colour "${!background ? backgroundRaw : foregroundRaw}"`,
    });
  }
  const luminance = background ? relativeLuminance(background) : null;
  const contrast = background && foreground ? contrastRatio(foreground, background) : null;
  if (luminance !== null && luminance < LIGHT_SURFACE_MIN_LUMINANCE) {
    failures.push({
      surface: surfaceName,
      code: 'dark-surface',
      message: `${surfaceName}: background ${backgroundRaw} is not a light surface (luminance ${luminance.toFixed(3)})`,
    });
  }
  if (contrast !== null && contrast < surface.minContrast) {
    failures.push({
      surface: surfaceName,
      code: 'low-contrast',
      message: `${surfaceName}: contrast ${contrast.toFixed(2)} below ${surface.minContrast}`,
    });
  }
  if (
    surface.exactBackground &&
    backgroundRaw !== undefined &&
    normaliseHex(backgroundRaw) !== normaliseHex(surface.exactBackground)
  ) {
    failures.push({
      surface: surfaceName,
      code: 'exact-mismatch',
      message: `${surfaceName}: background ${backgroundRaw} != Light Modern ${surface.exactBackground}`,
    });
  }
  return {
    backgroundKey: surface.backgroundKey,
    foregroundKey: surface.foregroundKey,
    background: backgroundRaw ?? null,
    foreground: foregroundRaw ?? null,
    luminance,
    contrast,
  };
}

/**
 * Audit resolved theme vars (`--editor-background` -> `#ffffff`, …)
 * as the Light Modern suite. Every surface is reported, pass or fail.
 */
export function auditLightModernSurfaces(
  resolvedVars: Record<string, string>,
  surfaces: LightModernSurface[] = LIGHT_MODERN_SURFACES,
): LightModernAudit {
  const failures: LightModernFailure[] = [];
  const report = surfaces.map((surface) => auditSurface(surface, resolvedVars, failures));
  return { ok: failures.length === 0, checked: surfaces.length, failures, surfaces: report };
}

/** One RGBA screenshot frame, row-major, 4 bytes per pixel — the
 * shape canvas ImageData and the visual-suite captures both use. */
export interface ScreenshotFrame {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

export interface ScreenshotDiffOptions {
  /** Per-channel delta (0..255) at or below which a pixel counts as
   * unchanged; absorbs antialiasing/compression noise. Default 8. */
  channelTolerance?: number;
  /** Changed-pixel ratio the diff may reach and still pass. Default 0.001. */
  maxChangedRatio?: number;
  /** Tile grid for the regional summary. Default 4x4. */
  tileColumns?: number;
  tileRows?: number;
}

export interface ScreenshotDiff {
  ok: boolean;
  /** Named refusal when the frames cannot be compared at all. */
  error: 'dimension-mismatch' | 'truncated-frame' | 'empty-frame' | null;
  width: number;
  height: number;
  totalPixels: number;
  changedPixels: number;
  changedRatio: number;
  /** Mean and max per-pixel channel delta over changed pixels. */
  meanDelta: number;
  maxDelta: number;
  /** Bounding box of changed pixels, null when nothing changed. */
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null;
  /** Per-tile changed ratios, row-major; worst tile named for triage. */
  tiles: number[];
  worstTile: { column: number; row: number; changedRatio: number } | null;
}

/**
 * Pixel-diff half of the side-by-side screenshot suite (PLAN 82):
 * compare a Dockflow capture against the reference VS Code capture
 * at the same window size. Fail-closed — mismatched or truncated
 * frames are named errors, never a silent pass; thresholds are
 * caller parameters so the suite stays configurable per surface.
 * Capturing the reference frame remains the harness's job.
 */
export function diffScreenshots(
  reference: ScreenshotFrame,
  actual: ScreenshotFrame,
  options: ScreenshotDiffOptions = {},
): ScreenshotDiff {
  const tolerance = Math.min(255, Math.max(0, options.channelTolerance ?? 8));
  const maxChangedRatio = Math.min(1, Math.max(0, options.maxChangedRatio ?? 0.001));
  const tileColumns = Math.max(1, Math.floor(options.tileColumns ?? 4));
  const tileRows = Math.max(1, Math.floor(options.tileRows ?? 4));
  const base: ScreenshotDiff = {
    ok: false,
    error: null,
    width: reference.width,
    height: reference.height,
    totalPixels: 0,
    changedPixels: 0,
    changedRatio: 0,
    meanDelta: 0,
    maxDelta: 0,
    bounds: null,
    tiles: [],
    worstTile: null,
  };
  if (reference.width !== actual.width || reference.height !== actual.height) {
    return { ...base, error: 'dimension-mismatch' };
  }
  const { width, height } = reference;
  if (width <= 0 || height <= 0) return { ...base, error: 'empty-frame' };
  const totalPixels = width * height;
  if (reference.data.length < totalPixels * 4 || actual.data.length < totalPixels * 4) {
    return { ...base, error: 'truncated-frame', totalPixels };
  }
  const tileChanged = new Array<number>(tileColumns * tileRows).fill(0);
  const tileTotals = new Array<number>(tileColumns * tileRows).fill(0);
  let changedPixels = 0;
  let deltaSum = 0;
  let maxDelta = 0;
  let bounds: ScreenshotDiff['bounds'] = null;
  for (let y = 0; y < height; y += 1) {
    const tileRow = Math.min(tileRows - 1, Math.floor((y / height) * tileRows));
    for (let x = 0; x < width; x += 1) {
      const tileColumn = Math.min(tileColumns - 1, Math.floor((x / width) * tileColumns));
      const tile = tileRow * tileColumns + tileColumn;
      tileTotals[tile] = (tileTotals[tile] ?? 0) + 1;
      const offset = (y * width + x) * 4;
      let delta = 0;
      for (let channel = 0; channel < 4; channel += 1) {
        delta = Math.max(
          delta,
          Math.abs((reference.data[offset + channel] ?? 0) - (actual.data[offset + channel] ?? 0)),
        );
      }
      if (delta <= tolerance) continue;
      changedPixels += 1;
      deltaSum += delta;
      maxDelta = Math.max(maxDelta, delta);
      tileChanged[tile] = (tileChanged[tile] ?? 0) + 1;
      bounds = bounds
        ? {
            minX: Math.min(bounds.minX, x),
            minY: Math.min(bounds.minY, y),
            maxX: Math.max(bounds.maxX, x),
            maxY: Math.max(bounds.maxY, y),
          }
        : { minX: x, minY: y, maxX: x, maxY: y };
    }
  }
  const tiles = tileChanged.map((changed, index) =>
    (tileTotals[index] ?? 0) > 0 ? changed / (tileTotals[index] as number) : 0,
  );
  let worstTile: ScreenshotDiff['worstTile'] = null;
  tiles.forEach((changedRatio, index) => {
    if (changedRatio > 0 && (!worstTile || changedRatio > worstTile.changedRatio)) {
      worstTile = {
        column: index % tileColumns,
        row: Math.floor(index / tileColumns),
        changedRatio,
      };
    }
  });
  const changedRatio = changedPixels / totalPixels;
  return {
    ok: changedRatio <= maxChangedRatio,
    error: null,
    width,
    height,
    totalPixels,
    changedPixels,
    changedRatio,
    meanDelta: changedPixels > 0 ? deltaSum / changedPixels : 0,
    maxDelta,
    bounds,
    tiles,
    worstTile,
  };
}

/**
 * §26 geometry/typography assertions, headless half: the harness
 * measures the rendered shell (DOM rects / computed font sizes) and
 * this audit compares each measurement against the VS Code value.
 * Only values the checklist pins are defaults (activity bar 48px,
 * sidebar 300px, tab bar 35px, status bar 22px, tree row 22px;
 * workbench 13px, editor 14px, sidebar title 11px) — title-bar and
 * panel-header heights ride the caller's `expected` overrides, and
 * every default is overridable so a user-customised shell audits
 * against its own configured sizes, never a hardcoded look.
 * Missing measurements are named failures, never skipped.
 */
export const VSCODE_WORKBENCH_GEOMETRY = {
  activityBarWidth: 48,
  sideBarWidth: 300,
  tabBarHeight: 35,
  statusBarHeight: 22,
  treeRowHeight: 22,
} as const;

export const VSCODE_WORKBENCH_TYPOGRAPHY = {
  workbenchFontSize: 13,
  editorFontSize: 14,
  sideBarTitleFontSize: 11,
} as const;

export type WorkbenchMetric =
  keyof typeof VSCODE_WORKBENCH_GEOMETRY | keyof typeof VSCODE_WORKBENCH_TYPOGRAPHY;

export interface WorkbenchMetricFailure {
  metric: string;
  code: 'missing-measurement' | 'metric-mismatch';
  expected: number;
  actual: number | null;
  message: string;
}

export interface WorkbenchMetricAudit {
  ok: boolean;
  checked: number;
  failures: WorkbenchMetricFailure[];
  metrics: Array<{
    metric: string;
    expected: number;
    actual: number | null;
    delta: number | null;
  }>;
}

export interface WorkbenchMetricOptions {
  /** Px a measurement may differ by and still pass. Default 0 (exact). */
  tolerancePx?: number;
  /** Per-metric expected overrides/additions (e.g. titleBarHeight). */
  expected?: Record<string, number>;
}

function auditMetrics(
  defaults: Record<string, number>,
  measured: Record<string, number | undefined>,
  options: WorkbenchMetricOptions,
): WorkbenchMetricAudit {
  const tolerance = Math.max(0, options.tolerancePx ?? 0);
  const expected = { ...defaults, ...options.expected };
  const failures: WorkbenchMetricFailure[] = [];
  const metrics = Object.entries(expected).map(([metric, want]) => {
    const actual = measured[metric];
    if (actual === undefined || !Number.isFinite(actual)) {
      failures.push({
        metric,
        code: 'missing-measurement',
        expected: want,
        actual: null,
        message: `${metric}: no measurement supplied (expected ${want}px)`,
      });
      return { metric, expected: want, actual: null, delta: null };
    }
    const delta = Math.abs(actual - want);
    if (delta > tolerance) {
      failures.push({
        metric,
        code: 'metric-mismatch',
        expected: want,
        actual,
        message: `${metric}: measured ${actual}px, expected ${want}px (delta ${delta}px)`,
      });
    }
    return { metric, expected: want, actual, delta };
  });
  return { ok: failures.length === 0, checked: metrics.length, failures, metrics };
}

/** Audit measured shell geometry (px) against the VS Code values. */
export function auditWorkbenchGeometry(
  measured: Partial<Record<keyof typeof VSCODE_WORKBENCH_GEOMETRY, number>> &
    Record<string, number | undefined>,
  options: WorkbenchMetricOptions = {},
): WorkbenchMetricAudit {
  return auditMetrics({ ...VSCODE_WORKBENCH_GEOMETRY }, measured, options);
}

/** Audit measured font sizes (px) against the VS Code values. */
export function auditWorkbenchTypography(
  measured: Partial<Record<keyof typeof VSCODE_WORKBENCH_TYPOGRAPHY, number>> &
    Record<string, number | undefined>,
  options: WorkbenchMetricOptions = {},
): WorkbenchMetricAudit {
  return auditMetrics({ ...VSCODE_WORKBENCH_TYPOGRAPHY }, measured, options);
}

/** One named colour sample point in a captured frame. */
export interface FrameColorSample {
  /** Surface name for triage, e.g. `activityBar.background`. */
  name: string;
  x: number;
  y: number;
  /** Expected CSS colour at that point (theme hex). */
  expected: string;
}

export interface FrameColorFailure {
  name: string;
  code:
    | 'empty-frame'
    | 'truncated-frame'
    | 'invalid-coordinate'
    | 'out-of-bounds'
    | 'unparseable-expected'
    | 'color-mismatch';
  expected: string;
  actual: string | null;
  /** Max per-channel delta incl. alpha; null when unsampleable. */
  delta: number | null;
  message: string;
}

export interface FrameColorAudit {
  ok: boolean;
  checked: number;
  failures: FrameColorFailure[];
  samples: Array<{
    name: string;
    x: number;
    y: number;
    expected: string;
    actual: string | null;
    delta: number | null;
  }>;
}

const toHex = (color: Rgba): string => {
  const part = (channel: number): string =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, '0');
  const rgb = `#${part(color.r)}${part(color.g)}${part(color.b)}`;
  return color.a >= 1 ? rgb : `${rgb}${part(color.a * 255)}`;
};

/**
 * §26 colour sampling, headless half: sample named points of a
 * captured frame and compare each against its theme hex. Default
 * tolerance is 0 delta, exactly as the checklist pins it; callers
 * may widen `maxDelta` for antialiased edges. Unsampleable points
 * (outside the frame, non-integer coordinates, unparseable expected
 * colour, truncated/empty frame) are named failures, never passes.
 */
export function sampleFrameColors(
  frame: ScreenshotFrame,
  samples: FrameColorSample[],
  options: { maxDelta?: number } = {},
): FrameColorAudit {
  const maxDelta = Math.min(255, Math.max(0, options.maxDelta ?? 0));
  const failures: FrameColorFailure[] = [];
  const frameError =
    frame.width <= 0 || frame.height <= 0
      ? ('empty-frame' as const)
      : frame.data.length < frame.width * frame.height * 4
        ? ('truncated-frame' as const)
        : null;
  const report = samples.map((sample) => {
    const fail = (
      code: FrameColorFailure['code'],
      actual: string | null,
      delta: number | null,
      message: string,
    ): FrameColorAudit['samples'][number] => {
      failures.push({ name: sample.name, code, expected: sample.expected, actual, delta, message });
      return {
        name: sample.name,
        x: sample.x,
        y: sample.y,
        expected: sample.expected,
        actual,
        delta,
      };
    };
    if (frameError) {
      return fail(
        frameError,
        null,
        null,
        `${sample.name}: frame is ${frameError.replace('-', ' ')}`,
      );
    }
    if (!Number.isInteger(sample.x) || !Number.isInteger(sample.y)) {
      return fail(
        'invalid-coordinate',
        null,
        null,
        `${sample.name}: sample point (${sample.x}, ${sample.y}) is not an integer pixel`,
      );
    }
    if (sample.x < 0 || sample.y < 0 || sample.x >= frame.width || sample.y >= frame.height) {
      return fail(
        'out-of-bounds',
        null,
        null,
        `${sample.name}: sample point (${sample.x}, ${sample.y}) outside ${frame.width}x${frame.height} frame`,
      );
    }
    const want = parseCssColor(sample.expected);
    if (!want) {
      return fail(
        'unparseable-expected',
        null,
        null,
        `${sample.name}: expected colour "${sample.expected}" is unparseable`,
      );
    }
    const offset = (sample.y * frame.width + sample.x) * 4;
    const actualColor: Rgba = {
      r: frame.data[offset] ?? 0,
      g: frame.data[offset + 1] ?? 0,
      b: frame.data[offset + 2] ?? 0,
      a: (frame.data[offset + 3] ?? 0) / 255,
    };
    const actual = toHex(actualColor);
    const delta = Math.max(
      Math.abs(actualColor.r - want.r),
      Math.abs(actualColor.g - want.g),
      Math.abs(actualColor.b - want.b),
      Math.abs(actualColor.a * 255 - want.a * 255),
    );
    if (delta > maxDelta) {
      return fail(
        'color-mismatch',
        actual,
        delta,
        `${sample.name}: sampled ${actual} at (${sample.x}, ${sample.y}), expected ${sample.expected} (delta ${delta})`,
      );
    }
    return {
      name: sample.name,
      x: sample.x,
      y: sample.y,
      expected: sample.expected,
      actual,
      delta,
    };
  });
  return { ok: failures.length === 0, checked: samples.length, failures, samples: report };
}
