import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { THEME_VARIABLES as LIB_THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const root = join(import.meta.dir, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const indexSheet = parseCss(read('packages/client/src/index.css'));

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

/** Class tokens a module actually carries, from its parsed structure. */
const classTokens = (path: string): string[] => {
  const structure = tsStructure(read(path));
  return [...structure.stringLiterals, ...structure.templates].flatMap((text) =>
    text.split(/\s+/),
  );
};

/**
 * One radius system (#1835): --radius is the single canonical,
 * user-adjustable corner radius. The scale and every surface token
 * derive from it by default; a surface may pin its own token in the
 * theme editor, but no default is a second hardcoded definition.
 * The only literal defaults are the canonical value itself, the
 * pill step, and flush surfaces that are square by construction.
 */
describe('one radius system', () => {
  test('every radius token default derives from the canonical --radius', () => {
    const literal = THEME_VARIABLES.filter((variable) => variable.name.includes('radius'))
      .filter((variable) => !variable.dark.includes('var(--'))
      .map((variable) => `${variable.name}=${variable.dark}`)
      .sort();
    expect(literal).toEqual([
      '--activitybar-button-radius=0px',
      '--agent-main-radius=0px',
      '--agent-sidebar-radius=0px',
      '--radius-full=999px',
      '--radius=0.625rem',
    ]);
    // The client and lib registries are duplicate definitions on dev;
    // their radius defaults must not diverge (lib generates the CSS
    // defaults, client feeds profile preview).
    const radiusDefaults = (variables: typeof THEME_VARIABLES) =>
      variables
        .filter((variable) => variable.name.includes('radius'))
        .map((variable) => `${variable.name}=${variable.dark}/${variable.light}`)
        .sort();
    expect(radiusDefaults(THEME_VARIABLES)).toEqual(radiusDefaults(LIB_THEME_VARIABLES));
  });

  test('the full scale derives and Tailwind steps resolve through it', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    const scale: Record<string, string> = {
      '--radius-xs': 'max(0px, calc(var(--radius) - 6px))',
      '--radius-sm': 'max(0px, calc(var(--radius) - 4px))',
      '--radius-md': 'max(0px, calc(var(--radius) - 2px))',
      '--radius-lg': 'var(--radius)',
      '--radius-xl': 'calc(var(--radius) + 4px)',
      '--radius-2xl': 'calc(var(--radius) + 8px)',
      '--radius-3xl': 'calc(var(--radius) + 12px)',
      '--radius-4xl': 'calc(var(--radius) + 16px)',
    };
    // @theme inline maps each Tailwind rounded-* step onto its token.
    // (parseCss drops @theme declarations beside its nested
    // @keyframes, so parse that one block's custom properties, the
    // same way theme-css-generation.test.ts reads @theme.)
    const themeInline = blockVars(read('packages/client/src/index.css'), '@theme inline');
    for (const [name, value] of Object.entries(scale)) {
      expect(byName.get(name)?.dark, name).toBe(value);
      expect(byName.get(name)?.light, name).toBe(value);
      expect(themeInline.get(name), name).toBe(`var(${name})`);
    }
    // Bare `rounded` (fixed 0.25rem in Tailwind) is rebound to the
    // small step, so it moves with the canonical radius too.
    expect(indexSheet.declaration('.rounded:not([class*="rounded-"])', 'border-radius')).toBe(
      'var(--radius-sm)',
    );
  });

  test('panel list, Image highlight, selects and Camera Raw share the derivation', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    // Panel-list rows and menu items: concentric / medium step.
    expect(byName.get('--panel-menu-row-radius')?.dark).toBe('var(--radius-md)');
    expect(byName.get('--menu-item-radius')?.dark).toBe(
      'max(0px, calc(var(--menu-radius) - var(--menu-padding)))',
    );
    // Controls: input and select share --input-radius, itself --radius.
    expect(byName.get('--input-radius')?.dark).toBe('var(--radius)');
    const select = classTokens('packages/lib/src/components/ui/select.tsx');
    expect(select).toContain('rounded-(--input-radius)');
    expect(select).toContain('data-[size=sm]:rounded-(--radius-md)');
    // Image + Camera Raw controls use the same input token, and the
    // layer-list highlight row uses the same medium step as panel rows.
    for (const path of [
      'plugins/image/components/image/RawSection.tsx',
      'plugins/image/components/image/RawPanelsSection.tsx',
      'plugins/image/components/image/AutomationSection.tsx',
    ]) {
      expect(classTokens(path), path).toContain('rounded-(--input-radius)');
    }
    expect(classTokens('plugins/image/components/ImagePanelLayersSection.tsx')).toContain(
      'rounded-(--radius-md)',
    );
  });
});
