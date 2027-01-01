import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES as CLIENT_THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { parseCss } from '../../scripts/css-rules';

/**
 * Labelled-tab minimum width (#1827): short panel titles (Music /
 * Vector / Image) rendered as cramped hug-content pills because the
 * --tab-min-width default was 0. The default now keeps a readable
 * minimum, scoped to tabs that carry a label so icon-only tabs stay
 * compact, and the label flex-grows so the close slot stays pinned
 * to the trailing inset instead of leaving dead space after it.
 */
const sheet = parseCss(readFileSync('packages/client/src/index.css', 'utf8'));

function pxDefault(variables: typeof THEME_VARIABLES, name: string): number {
  const variable = variables.find((entry) => entry.name === name);
  if (variable === undefined) throw new Error(`${name} is not registered`);
  const match = /^(\d+(?:\.\d+)?)px$/.exec(variable.dark.trim());
  if (match === null) throw new Error(`${name} default is not a px length: ${variable.dark}`);
  return Number(match[1]);
}

describe('labelled tab minimum width', () => {
  test('default minimum leaves room for icon, label and close', () => {
    const minWidth = pxDefault(THEME_VARIABLES, '--tab-min-width');
    // Chrome alone (insets + icon + gaps + close slot) is ~50px; the
    // minimum must clear it with a readable label slot to spare, and
    // stay below the fixed-sizing width it is the floor for.
    expect(minWidth).toBeGreaterThan(100);
    expect(minWidth).toBeLessThan(pxDefault(THEME_VARIABLES, '--tab-fixed-width'));
  });

  test('client and lib registries agree on the default', () => {
    expect(pxDefault(CLIENT_THEME_VARIABLES, '--tab-min-width')).toBe(
      pxDefault(THEME_VARIABLES, '--tab-min-width'),
    );
  });

  test('minimum applies to labelled tabs in fit sizing only', () => {
    const selector =
      'html:not([data-tab-sizing="shrink"]):not([data-tab-sizing="fixed"]) ' +
      '.dv-groupview:not(.dv-groupview-header-left):not(.dv-groupview-header-right) ' +
      '.dv-tab:has(.dockflow-tab-label)';
    expect(sheet.declaration(selector, 'min-width')).toBe('var(--tab-min-width)');
    // Shrink sizing still shares the strip equally below the minimum.
    expect(
      sheet.declaration('html[data-tab-sizing="shrink"] .dv-tabs-container .dv-tab', 'min-width'),
    ).toBe('0');
  });

  test('label flex-grows so the close slot keeps its trailing inset', () => {
    expect(sheet.declaration('.dv-tab .dockflow-tab-label', 'flex')).toBe('1 1 auto');
    expect(sheet.declaration('.dv-tab .dockflow-tab-label', 'min-width')).toBe('0');
  });
});
