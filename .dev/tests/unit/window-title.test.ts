import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SHELL_ELEMENT_MAP } from '@/lib/shell-layout';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { resolveWindowTitleText } from '@/lib/window-title/resolve-window-title-text';
import { readSourceWithParts } from './read-source-with-parts';

const read = readSourceWithParts;
type ProfileDoc = {
  settings: {
    'appearance.themeVars': Record<string, Record<string, string>>;
    'general.shellLayout': { regions: { titlebar: Array<{ elementId: string }> } };
  };
};
const yamlDoc = (path: string) => parseYaml<ProfileDoc>(read(path));

describe('window title element (STYLING-ENGINE §L)', () => {
  test('template expands, else panel title, else app name; junk is unset', () => {
    expect(
      resolveWindowTitleText({
        template: '${activeEditorShort} — ${appName}',
        activeFilePath: 'packages/client/src/index.ts',
        activePanelTitle: 'Code',
      }),
    ).toBe('index.ts — Dockflow');
    expect(resolveWindowTitleText({ template: '', activePanelTitle: 'Explorer' })).toBe('Explorer');
    expect(resolveWindowTitleText({ template: 42, activePanelTitle: '  ' })).toBe('Dockflow');
    expect(resolveWindowTitleText({ template: null })).toBe('Dockflow');
  });

  test('registered as a general shell element owning window.title', () => {
    const def = SHELL_ELEMENT_MAP.get('window-title');
    expect(def?.allowedRegions).toEqual([
      'titlebar',
      'toolbar',
      'statusbar',
      'sidebar',
      'activitybar',
    ]);
    expect(def?.settingsKeys).toEqual(['window.title']);
    expect(def?.defaultFlexGrow).toBe(1);
    expect(read('packages/client/src/components/shell-elements.tsx')).toContain(
      "'window-title': WindowTitleElement",
    );
  });

  test('title vars registered with stock defaults in generated CSS', () => {
    const css =
      read('packages/client/src/theme-defaults.generated.css') +
      read('packages/client/src/index.css');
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
      const layout = yamlDoc(`.data/resourcepacks/${profile}/profiles/layout.yaml`);
      const titlebar = layout.settings['general.shellLayout'].regions.titlebar;
      expect(
        titlebar.some((inst: { elementId: string }) => inst.elementId === 'window-title'),
      ).toBe(true);
      const color = yamlDoc(`.data/resourcepacks/${profile}/profiles/color.yaml`);
      for (const mode of ['dark', 'light']) {
        expect(color.settings['appearance.themeVars']![mode]!['--window-title-align']).toBe(align);
      }
    }
  });
});

import { buildFaviconSvg } from '../../../packages/client/src/lib/window-title/build-favicon-svg';
import { buildWindowTitle } from '../../../packages/client/src/lib/window-title/build-window-title';
import { countDirtyFiles } from '../../../packages/client/src/lib/window-title/count-dirty-files';

describe('window title', () => {
  test('panel, workspace, app — dirty dot only when unsaved', () => {
    expect(
      buildWindowTitle({ panelTitle: 'App.tsx', workspaceLabel: 'dockflow', dirtyCount: 0 }),
    ).toBe('App.tsx — dockflow — Dockflow');
    expect(
      buildWindowTitle({ panelTitle: 'App.tsx', workspaceLabel: 'dockflow', dirtyCount: 2 }),
    ).toBe('● App.tsx — dockflow — Dockflow');
  });

  test('empty and duplicate segments drop out', () => {
    expect(buildWindowTitle({ panelTitle: null, workspaceLabel: null, dirtyCount: 0 })).toBe(
      'Dockflow',
    );
    expect(buildWindowTitle({ panelTitle: '  ', workspaceLabel: 'dockflow', dirtyCount: 0 })).toBe(
      'dockflow — Dockflow',
    );
    expect(
      buildWindowTitle({ panelTitle: 'Dockflow', workspaceLabel: 'Dockflow', dirtyCount: 0 }),
    ).toBe('Dockflow');
  });

  test('dirty counting ignores cleared flags', () => {
    expect(countDirtyFiles({})).toBe(0);
    expect(countDirtyFiles({ 'a.ts': true, 'b.ts': false, 'c.ts': true })).toBe(2);
  });

  test('favicon carries the dirty dot and escapes theme colours', () => {
    const clean = decodeURIComponent(buildFaviconSvg(false, '#111', '#eee'));
    const dirty = decodeURIComponent(buildFaviconSvg(true, '#111', '#eee'));
    expect(clean.match(/<circle/g) ?? []).toEqual([]);
    expect(dirty).toContain('<circle');
    expect(dirty).toContain('fill="#111"');
    const hostile = decodeURIComponent(buildFaviconSvg(false, '"><script>', '#eee'));
    expect(hostile.match(/<script>/g) ?? []).toEqual([]);
    expect(buildFaviconSvg(false, '', '')).toContain(encodeURIComponent('#181818'));
  });
});
