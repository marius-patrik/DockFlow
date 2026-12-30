import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ThemeVariable } from '../../../packages/client/src/lib/theme';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';
import { GENERATED_THEME_CSS_PATH, renderThemeDefaultsCss } from '../../scripts/generate-theme-css';
import { tsStructure } from '../../scripts/ts-structure';

const read = (file: string) => readFileSync(path.join(import.meta.dir, '../../..', file), 'utf8');

/** Custom-property declarations in one top-level block of a stylesheet. */
function blockVars(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(start, css.indexOf('\n}', start));
  return new Map(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].flatMap((match) => {
      const [, name, value] = match;
      return name !== undefined && value !== undefined ? [[name, value.trim()] as const] : [];
    }),
  );
}

describe('CSS defaults generated from the registry (styling engine)', () => {
  test('checked-in generated stylesheet is a fresh render of the registry', () => {
    expect(read(GENERATED_THEME_CSS_PATH)).toBe(renderThemeDefaultsCss(THEME_VARIABLES));
  });

  test('generated :root carries every registry dark default exactly', () => {
    const root = blockVars(read(GENERATED_THEME_CSS_PATH), ':root');
    expect(root.size).toBe(THEME_VARIABLES.length);
    for (const variable of THEME_VARIABLES) {
      expect(root.get(variable.name)).toBe(variable.dark);
    }
  });

  test('generated .light carries exactly the vars whose light default differs', () => {
    const light = blockVars(read(GENERATED_THEME_CSS_PATH), '.light');
    const diffs = THEME_VARIABLES.filter((variable) => variable.light !== variable.dark);
    expect(light.size).toBe(diffs.length);
    expect(diffs.length).toBeGreaterThan(0);
    for (const variable of diffs) {
      expect(light.get(variable.name)).toBe(variable.light);
    }
  });

  test('the app consumes the generated defaults through index.css', () => {
    expect(tsStructure(read('packages/client/src/index.tsx')).imports).toContain('./index.css');
    const indexCss = parseCss(read('packages/client/src/index.css'));
    // Exact import sequence: the generated defaults layer in before
    // the sheet's own rules consume the vars.
    expect(indexCss.imports).toEqual([
      'tailwindcss',
      'tw-animate-css',
      'dockview-react/dist/styles/dockview.css',
      './theme-defaults.generated.css',
    ]);
  });

  test('index.css holds no hand-written registered default; @theme mirrors the registry', () => {
    // .dev/scripts/theme-drift.ts enforces the same rules in verify; this is
    // the fast unit-level pin on the two files this mechanism owns.
    const indexCss = read('packages/client/src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const registered = new Set(THEME_VARIABLES.map((variable) => variable.name));
    for (const selector of [':root', '.dark', '.light', 'html']) {
      let from = 0;
      for (;;) {
        const found = indexCss.indexOf(`\n${selector} {`, from);
        if (found === -1) break;
        const body = indexCss.slice(found, indexCss.indexOf('\n}', found));
        for (const match of body.matchAll(/(--[\w-]+)\s*:/g)) {
          const name = match[1];
          if (name === undefined) throw new Error('custom property match without a name');
          expect(registered.has(name)).toBe(false);
        }
        from = found + 1;
      }
    }
    const theme = blockVars(indexCss, '@theme');
    for (const variable of THEME_VARIABLES) {
      const mirrored = theme.get(variable.name);
      if (mirrored !== undefined) expect(mirrored).toBe(variable.dark);
    }
  });

  test('render groups by registry group and omits light values equal to dark', () => {
    const variables: ThemeVariable[] = [
      { group: 'Core', name: '--a', label: 'A', type: 'color', dark: 'red', light: 'red' },
      { group: 'Core', name: '--b', label: 'B', type: 'color', dark: 'black', light: 'white' },
      { group: 'Shell', name: '--c', label: 'C', type: 'length', dark: '1px', light: '2px' },
    ];
    const css = renderThemeDefaultsCss(variables);
    expect(css).toContain(':root {\n  /* Core */\n  --a: red;\n  --b: black;\n  /* Shell */');
    const light = blockVars(css, '.light');
    expect([...light.entries()]).toEqual([
      ['--b', 'white'],
      ['--c', '2px'],
    ]);
    // Deterministic: rendering the same registry twice is byte-identical.
    expect(renderThemeDefaultsCss(variables)).toBe(css);
  });

  test('render refuses duplicate names and unrenderable values', () => {
    const base: ThemeVariable = {
      group: 'Core',
      name: '--a',
      label: 'A',
      type: 'color',
      dark: 'red',
      light: 'red',
    };
    expect(() => renderThemeDefaultsCss([base, base])).toThrow('duplicate theme var: --a');
    expect(() => renderThemeDefaultsCss([{ ...base, dark: 'red; } body { color: blue' }])).toThrow(
      'unrenderable CSS value',
    );
    expect(() => renderThemeDefaultsCss([{ ...base, name: '--a b' }])).toThrow(
      'not a plain custom property',
    );
  });
});
