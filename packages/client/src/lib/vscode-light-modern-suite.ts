/**
 * VS Code Light Modern visual suite, headless half (parity §17/§26,
 * PLAN 82): audit resolved theme-var values for the Light Modern
 * surfaces — every audited background must actually be light, every
 * foreground/background pair must clear a contrast floor, and the
 * core editor surface must match Light Modern's exact hex. Pure,
 * shared client/server; the side-by-side screenshot diff against a
 * reference VS Code remains.
 *
 * Input is the resolved colour layer (theme var name -> CSS colour),
 * the same values the shell paints with, keyed through
 * VSCODE_COLOR_MAP so the suite audits VS Code colour keys, not
 * Dockflow var names. Missing/unparseable values are named failures,
 * never skipped silently.
 */

import { VSCODE_COLOR_MAP } from './vscode-color-map';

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
