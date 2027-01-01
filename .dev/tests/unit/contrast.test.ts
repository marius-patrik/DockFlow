import { describe, expect, test } from 'bun:test';
import { accentInk } from '../../../packages/client/src/lib/contrast/accent-ink';
import { contrastRatio } from '../../../packages/client/src/lib/contrast/contrast-ratio';
import { checkContrast } from '../../../packages/lib/src/contrast/check-contrast';
import { contrastPairs } from '../../../packages/lib/src/contrast/contrast-pairs';
import { fixContrast } from '../../../packages/lib/src/contrast/fix-contrast';
import { resolveVarColor } from '../../../packages/lib/src/contrast/resolve-var-color';

const vars = (entries: Record<string, string>) => new Map(Object.entries(entries));

describe('resolveVarColor', () => {
  test('plain colours, var chains and fallbacks', () => {
    const map = vars({ '--a': '#112233', '--b': 'var(--a)', '--c': 'var(--missing, #ffffff)' });
    expect(resolveVarColor('var(--b)', map)).toEqual({ r: 17, g: 34, b: 51, a: 1 });
    expect(resolveVarColor('var(--c)', map)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(resolveVarColor('var(--missing)', map)).toBeNull();
    expect(resolveVarColor('oklch(1 0 0)', map)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
  });
  test('color-mix with transparent scales alpha, two-colour mix blends', () => {
    const map = vars({ '--a': '#ff0000' });
    const tint = resolveVarColor('color-mix(in oklch, var(--a) 25%, transparent)', map);
    expect(tint?.a).toBeCloseTo(0.25);
    expect(tint?.r).toBeCloseTo(255);
    const blend = resolveVarColor('color-mix(in oklch, #000000 50%, #ffffff)', map);
    expect(blend?.r).toBeCloseTo(127.5);
    expect(blend?.a).toBe(1);
  });
  test('cycles and junk resolve to null', () => {
    const map = vars({ '--a': 'var(--b)', '--b': 'var(--a)' });
    expect(resolveVarColor('var(--a)', map)).toBeNull();
    expect(resolveVarColor('not-a-colour', map)).toBeNull();
  });
});

describe('contrastRatio', () => {
  test('black on white is 21, identical colours are 1', () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(contrastRatio(black, white)).toBeCloseTo(21);
    expect(contrastRatio(white, white)).toBeCloseTo(1);
  });
  test('translucent foreground composites over the background', () => {
    const halfBlack = { r: 0, g: 0, b: 0, a: 0.5 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const grey = { r: 127.5, g: 127.5, b: 127.5, a: 1 };
    expect(contrastRatio(halfBlack, white)).toBeCloseTo(contrastRatio(grey, white));
  });
});

describe('contrastPairs', () => {
  test('foreground vars pair with their surface at AA thresholds', () => {
    const pairs = contrastPairs([
      '--background',
      '--foreground',
      '--card',
      '--card-foreground',
      '--muted-foreground',
      '--tab-inactive-foreground',
      '--ring',
    ]);
    expect(pairs).toContainEqual({
      foreground: '--foreground',
      background: '--background',
      threshold: 4.5,
    });
    expect(pairs).toContainEqual({
      foreground: '--card-foreground',
      background: '--card',
      threshold: 4.5,
    });
    expect(pairs).toContainEqual({
      foreground: '--muted-foreground',
      background: '--background',
      threshold: 4.5,
    });
    expect(pairs).toContainEqual({
      foreground: '--tab-inactive-foreground',
      background: '--background',
      threshold: 3,
    });
    expect(pairs).toContainEqual({
      foreground: '--ring',
      background: '--background',
      threshold: 3,
    });
    expect(pairs.some((pair) => pair.foreground.includes('-glyph-'))).toBe(false);
  });
  test('non-text graphical vars meet 3:1, decorative separators are exempt', () => {
    const pairs = contrastPairs([
      '--background',
      '--symbol-icon-class-foreground',
      '--chat-working-progress-stable-icon-foreground',
      '--diff-editor-overview-removed-foreground',
      '--text-separator-foreground',
      '--editor-ruler-foreground',
      '--activitybar-background',
      '--activitybar-inactive-foreground',
      '--chat-lines-added-foreground',
    ]);
    for (const foreground of [
      '--symbol-icon-class-foreground',
      '--chat-working-progress-stable-icon-foreground',
      '--diff-editor-overview-removed-foreground',
    ]) {
      expect(pairs).toContainEqual({ foreground, background: '--background', threshold: 3 });
    }
    expect(pairs.some((pair) => pair.foreground === '--text-separator-foreground')).toBe(false);
    // The faint editor column ruler is a decorative guide line (#1834),
    // not text: exempt like a separator.
    expect(pairs.some((pair) => pair.foreground === '--editor-ruler-foreground')).toBe(false);
    expect(pairs).toContainEqual({
      foreground: '--activitybar-inactive-foreground',
      background: '--activitybar-background',
      threshold: 3,
    });
    // Text stays at the 1.4.3 threshold.
    expect(pairs).toContainEqual({
      foreground: '--chat-lines-added-foreground',
      background: '--background',
      threshold: 4.5,
    });
  });
  test('-background surface wins over the base var', () => {
    const pairs = contrastPairs([
      '--background',
      '--status-error',
      '--status-error-background',
      '--status-error-foreground',
    ]);
    expect(pairs).toContainEqual({
      foreground: '--status-error-foreground',
      background: '--status-error-background',
      threshold: 4.5,
    });
  });
});

describe('checkContrast', () => {
  test('measures, flags failures worst-first, skips unresolvable pairs', () => {
    const results = checkContrast(
      vars({
        '--background': '#ffffff',
        '--foreground': '#000000',
        '--card': '#ffffff',
        '--card-foreground': '#eeeeee',
        '--broken-foreground': 'var(--missing)',
      }),
    );
    const card = results.find((result) => result.foreground === '--card-foreground');
    expect(card?.pass).toBe(false);
    expect(card?.ratio).toBeLessThan(1.2);
    expect(results[0]!.foreground).toBe('--card-foreground');
    expect(results.find((result) => result.foreground === '--foreground')?.pass).toBe(true);
    expect(results.some((result) => result.foreground === '--broken-foreground')).toBe(false);
  });
  test('translucent surface composites over the app background', () => {
    const results = checkContrast(
      vars({
        '--background': '#ffffff',
        '--peek-view-result-selection-background': '#3399ff33',
        '--peek-view-result-selection-foreground': '#1a1a1a',
      }),
    );
    const selection = results.find(
      (result) => result.foreground === '--peek-view-result-selection-foreground',
    );
    // Dark text on the pale composited tint passes; measured against the
    // opaque blue hue it would fail.
    expect(selection?.pass).toBe(true);
    expect(selection?.ratio).toBeGreaterThan(4.5);
  });
  test('transparent button background falls back to the base surface', () => {
    const results = checkContrast(
      vars({
        '--background': '#ffffff',
        '--primary': '#000000',
        '--primary-button-background': 'transparent',
        '--primary-foreground': '#ffffff',
      }),
    );
    expect(results).toContainEqual(
      expect.objectContaining({
        foreground: '--primary-foreground',
        background: '--primary',
        pass: true,
      }),
    );
  });
});

describe('accentInk (UX §7 accent tints across hues)', () => {
  test('ink reaches AA on every hue/lightness/chroma accent', () => {
    let worst = Number.POSITIVE_INFINITY;
    for (let hue = 0; hue < 360; hue += 10) {
      for (const lightness of [0.25, 0.4, 0.55, 0.67, 0.75, 0.85]) {
        for (const chroma of [0.05, 0.15, 0.25]) {
          const accent = `oklch(${lightness} ${chroma} ${hue})`;
          const vars = new Map<string, string>();
          const ink = resolveVarColor(accentInk(accent), vars);
          const surface = resolveVarColor(accent, vars);
          expect(ink).not.toBeNull();
          expect(surface).not.toBeNull();
          if (ink && surface) worst = Math.min(worst, contrastRatio(ink, surface));
        }
      }
    }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });
  test('soft ink on plain accents, measured ink on saturated cyan', () => {
    expect(accentInk('#000000')).toBe('oklch(0.98 0 0)');
    expect(accentInk('#ffffff')).toBe('oklch(0.12 0 0)');
    // oklch L 0.67 cyan: white ink measures ~2:1, dark ink wins.
    expect(accentInk('oklch(0.67 0.25 185)')).toContain('oklch(0');
  });
});

describe('fixContrast (theme editor one-click fix)', () => {
  test('darkens a pale foreground on white until AA, keeping hue family', () => {
    const vars = new Map<string, string>();
    const fixed = fixContrast('#9db8e8', '#ffffff', vars, 4.5);
    expect(fixed).not.toBeNull();
    const colour = fixed ? resolveVarColor(fixed, vars) : null;
    const white = resolveVarColor('#ffffff', vars);
    expect(colour && white ? contrastRatio(colour, white) : 0).toBeGreaterThanOrEqual(4.5);
    // Still blue-dominant, not flattened to grey/black.
    expect(colour && colour.b > colour.r).toBe(true);
  });
  test('lightens a dark foreground on black; passing pairs need no fix', () => {
    const vars = new Map<string, string>();
    const fixed = fixContrast('#333a44', '#000000', vars, 4.5);
    const colour = fixed ? resolveVarColor(fixed, vars) : null;
    const black = resolveVarColor('#000000', vars);
    expect(colour && black ? contrastRatio(colour, black) : 0).toBeGreaterThanOrEqual(4.5);
    expect(fixContrast('#000000', '#ffffff', vars, 4.5)).toBeNull();
    expect(fixContrast('var(--missing)', '#ffffff', vars, 4.5)).toBeNull();
  });
});
