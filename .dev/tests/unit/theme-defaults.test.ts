import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { GENERATED_THEME_CSS_PATH, renderThemeDefaultsCss } from '../../scripts/generate-theme-css';

const read = (file: string) => readFileSync(path.join(import.meta.dir, '../../..', file), 'utf8');

/** Declarations of every top-level block for one selector. */
function blockVars(css: string, selector: string): Map<string, string> {
  const vars = new Map<string, string>();
  const stripped = `\n${css.replace(/\/\*[\s\S]*?\*\//g, '')}`;
  let from = 0;
  for (;;) {
    const start = stripped.indexOf(`\n${selector} {`, from);
    if (start === -1) return vars;
    let depth = 0;
    let end = start;
    for (; end < stripped.length; end++) {
      if (stripped[end] === '{') depth++;
      else if (stripped[end] === '}' && --depth === 0) break;
    }
    for (const match of stripped.slice(start, end).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      const [, name, value] = match;
      if (name === undefined || value === undefined)
        throw new Error('custom property match without a name or value');
      vars.set(name, value.trim());
    }
    from = end;
  }
}

describe('CSS defaults generated from the registry (styling §A)', () => {
  test('generator output equals the committed generated CSS', () => {
    expect(read(GENERATED_THEME_CSS_PATH)).toBe(renderThemeDefaultsCss(THEME_VARIABLES));
  });

  test(':root carries every dark default, .light only differing light values', () => {
    const css = read(GENERATED_THEME_CSS_PATH);
    const root = blockVars(css, ':root');
    const light = blockVars(css, '.light');
    expect(root.size).toBe(THEME_VARIABLES.length);
    for (const variable of THEME_VARIABLES) {
      expect(root.get(variable.name)).toBe(variable.dark.trim());
      if (variable.light === variable.dark) {
        expect(light.has(variable.name)).toBe(false);
      } else {
        expect(light.get(variable.name)).toBe(variable.light.trim());
      }
    }
    expect(light.size).toBe(THEME_VARIABLES.filter((v) => v.light !== v.dark).length);
  });

  test('index.css imports the generated defaults before its own :root rules', () => {
    const lines = read('packages/client/src/index.css')
      .split('\n')
      .map((line) => line.trim());
    const importAt = lines.indexOf('@import "./theme-defaults.generated.css";');
    expect(importAt).toBeGreaterThanOrEqual(0);
    expect(importAt).toBeLessThan(lines.indexOf(':root {'));
  });

  test('no registered default is redeclared in index.css :root/.dark/.light', () => {
    const index = read('packages/client/src/index.css');
    const registered = new Set(THEME_VARIABLES.map((v) => v.name));
    for (const selector of [':root', '.dark', '.light']) {
      for (const name of blockVars(index, selector).keys()) {
        expect(registered.has(name), `${selector} redeclares ${name}`).toBe(false);
      }
    }
  });
});
