import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { SHELL_ELEMENT_MAP } from '@/lib/shell-layout';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { resolveWindowTitleText } from '@/lib/window-title/resolve-window-title-text';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const json = (path: string) => JSON.parse(read(path));

describe('window title element (STYLING-ENGINE §L)', () => {
  test('template expands, else panel title, else app name; junk is unset', () => {
    expect(
      resolveWindowTitleText({
        template: '${activeEditorShort} — ${appName}',
        activeFilePath: 'src/index.ts',
        activePanelTitle: 'Code',
      }),
    ).toBe('index.ts — Dockflow');
    expect(resolveWindowTitleText({ template: '', activePanelTitle: 'Explorer' })).toBe('Explorer');
    expect(resolveWindowTitleText({ template: 42, activePanelTitle: '  ' })).toBe('Dockflow');
    expect(resolveWindowTitleText({ template: null })).toBe('Dockflow');
  });

  test('registered as a general shell element owning window.title', () => {
    const def = SHELL_ELEMENT_MAP.get('window-title');
    expect(def?.allowedRegions).toEqual(['titlebar', 'statusbar', 'sidebar']);
    expect(def?.settingsKeys).toEqual(['window.title']);
    expect(def?.defaultFlexGrow).toBe(1);
    expect(read('src/components/shell-elements.tsx')).toContain(
      "'window-title': WindowTitleElement",
    );
  });

  test('title vars registered with stock defaults in index.css', () => {
    const css = read('src/index.css');
    const names = [
      '--window-title-align',
      '--window-title-font',
      '--window-title-font-size',
      '--window-title-font-weight',
      '--window-title-color',
      '--window-title-letter-spacing',
      '--window-title-transform',
      '--window-title-max-width',
      '--window-title-opacity',
    ];
    for (const name of names) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Shell');
      expect(css).toContain(`${name}: ${variable?.dark};`);
      expect(css).toContain(`var(${name})`);
    }
  });

  test('macOS centres and Windows left-aligns as profile data only', () => {
    for (const [profile, align] of [
      ['macos', 'center'],
      ['windows', 'left'],
    ] as const) {
      const layout = json(`profiles/${profile}/layout.json`);
      const titlebar = layout.settings['general.shellLayout'].regions.titlebar;
      expect(
        titlebar.some((inst: { elementId: string }) => inst.elementId === 'window-title'),
      ).toBe(true);
      const color = json(`profiles/${profile}/color.json`);
      for (const mode of ['dark', 'light']) {
        expect(color.settings['appearance.themeVars'][mode]['--window-title-align']).toBe(align);
      }
    }
  });
});
