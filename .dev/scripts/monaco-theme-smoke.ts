/**
 * Monaco theme derivation smoke: stub CSS vars, build the theme, assert
 * chrome/syntax colours follow the shell palette and profile vars.
 * Run: bun run .dev/scripts/monaco-theme-smoke.ts
 */
import { readFileSync } from 'node:fs';
import { buildMonacoTheme } from '@dockflow/plugin-code/functions/build-monaco-theme';
import type * as monaco from 'monaco-editor';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { THEME_VARIABLES } from '../../packages/lib/src/theme-registry';

let vars: Record<string, string> = {};
// themeColorHex reads computed vars off <html>; stub the two globals it uses.
(globalThis as Record<string, unknown>).document = { documentElement: {} };
(globalThis as Record<string, unknown>).getComputedStyle = () => ({
  getPropertyValue: (name: string) => vars[name] ?? '',
});

let failures = 0;
function check(label: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`);
  if (!condition) failures++;
}

// Dockflow defaults: --editor-* are var() chains into the shell palette.
vars = {
  '--background': 'oklch(0.145 0 0)',
  '--foreground': 'oklch(0.985 0 0)',
  '--editor-background': 'var(--background)',
  '--editor-foreground': 'var(--foreground)',
  '--editor-selection': 'var(--selection)',
  '--selection': 'oklch(0.55 0.14 275 / 45%)',
  '--editor-cursor': 'var(--highlight-color)',
  '--highlight-color': '#7c6cf0',
  '--editor-widget-background': 'var(--popover)',
  '--popover': 'oklch(0.205 0 0)',
  '--editor-widget-foreground': 'var(--popover-foreground)',
  '--popover-foreground': 'oklch(0.985 0 0)',
  '--editor-widget-border': 'var(--border)',
  '--border': 'oklch(1 0 0 / 10%)',
  '--accent': 'oklch(0.269 0 0)',
  '--accent-foreground': 'oklch(0.985 0 0)',
  '--muted-foreground': 'oklch(0.708 0 0)',
  '--ring': '#7c6cf0',
  '--editor-keyword': 'var(--terminal-magenta)',
  '--terminal-magenta': '#bc3fbc',
  '--editor-string': 'var(--terminal-green)',
  '--terminal-green': '#0dbc79',
};
const dark = buildMonacoTheme(true);
check(
  'editor bg follows --background chain',
  dark.colors['editor.background'] === '#0a0a0a',
  dark.colors['editor.background'],
);
check(
  'selection follows accent-derived --selection',
  dark.colors['editor.selectionBackground']!.startsWith('#'),
  dark.colors['editor.selectionBackground'],
);
check('cursor follows highlight colour', dark.colors['editorCursor.foreground'] === '#7c6cf0');
check(
  'suggest widget uses popover surface',
  dark.colors['editorSuggestWidget.background'] === dark.colors['editorWidget.background'],
);
check(
  'find match uses highlight, not stock blue',
  dark.colors['editor.findMatchBorder'] === '#7c6cf0',
);
check('scrollbar slider themed', Boolean(dark.colors['scrollbarSlider.background']));
check('minimap themed', dark.colors['minimap.background'] === dark.colors['editor.background']);
check('bracket guides themed', Boolean(dark.colors['editorBracketPairGuide.activeBackground1']));
const keyword = dark.rules.find((rule: monaco.editor.ITokenThemeRule) => rule.token === 'keyword');
check(
  'keyword syntax from terminal palette',
  keyword?.foreground === 'bc3fbc',
  keyword?.foreground,
);
const comment = dark.rules.find((rule: monaco.editor.ITokenThemeRule) => rule.token === 'comment');
check('comment italic muted', comment?.fontStyle === 'italic');

// Claude light profile vars change the derived theme wholesale.
vars = {
  ...vars,
  '--editor-background': '#faf9f5',
  '--editor-foreground': '#3d3929',
  '--editor-selection': '#d9775733',
  '--editor-cursor': '#c15f3c',
  '--editor-widget-background': '#ffffff',
  '--editor-widget-foreground': '#3d3929',
  '--editor-widget-border': '#e3e0d3',
  '--highlight-color': '#d97757',
  '--editor-keyword': '#c15f3c',
  '--editor-string': '#5a7d3c',
};
const claude = buildMonacoTheme(false);
check('profile editor bg applied', claude.colors['editor.background'] === '#faf9f5');
check('profile selection applied', claude.colors['editor.selectionBackground'] === '#d9775733');
check('profile widget applied', claude.colors['editorHoverWidget.background'] === '#ffffff');
check(
  'profile keyword applied',
  claude.rules.find((rule: monaco.editor.ITokenThemeRule) => rule.token === 'keyword')
    ?.foreground === 'c15f3c',
);

// Every built-in profile (except Dockflow, which derives) pins editor vars.
for (const profile of ['vscode', 'claude', 'chatgpt', 'macos', 'windows']) {
  const color = parseYaml<{
    settings: { 'appearance.themeVars': { dark: Record<string, string> } };
  }>(readFileSync(`.data/resourcepacks/${profile}/profiles/color.yaml`, 'utf8'));
  const darkVars = color.settings['appearance.themeVars'].dark;
  check(
    `${profile} profile editor+syntax+mono vars`,
    Boolean(
      darkVars['--editor-selection'] &&
        darkVars['--editor-keyword'] &&
        darkVars['--editor-widget-background'] &&
        darkVars['--font-mono'],
    ),
  );
}

// Registry and generated CSS defaults carry the same --editor-* set.
const css =
  readFileSync('packages/client/src/theme-defaults.generated.css', 'utf8') +
  readFileSync('packages/client/src/index.css', 'utf8');
const registryEditorVars = THEME_VARIABLES.filter((v) => v.name.startsWith('--editor-')).map(
  (v) => v.name,
);
const missingEditorVars = registryEditorVars.filter((name) => css.split(`${name}:`).length < 2);
check(
  'generated CSS defines every registry editor var',
  missingEditorVars.length === 0,
  missingEditorVars.join(','),
);

if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('monaco theme smoke: all ok');
