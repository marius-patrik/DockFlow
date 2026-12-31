import { describe, expect, test } from 'bun:test';
import { panelSearchAliases } from '../../../packages/client/src/lib/palette/panel-search-aliases';
import { rankPaletteItems } from '../../../packages/client/src/lib/palette/rank-palette-items';

/**
 * Palette acceptance (UX §2): the top result is the intended one for
 * the 50 most common intents, ranked by the same pure function the
 * palette UI uses, over its curated groups (panels, layout, git,
 * account). Registry commands and settings rank through the same path.
 */
const LABELS = [
  'Open Explorer',
  'Open Source Control',
  'Open Repository',
  'Open Diagram',
  'Open Database',
  'Open Agent',
  'Open Browser',
  'Open Keychain',
  'Open Document',
  'Open Image',
  'Open Slide',
  'Open Sheet',
  'Open Illustrator',
  'Open Terminal',
  'Open Problems',
  'Open Remote',
  'Open Blender',
  'Open KiCad',
  'Open CAD',
  'Open Music',
  'Open Video',
  'Open Preferences',
  'Edit shell layout',
  'Split right',
  'Split below',
  'Float panel',
  'Maximize / restore panel',
  'Close active panel',
  'Toggle secondary panel',
  'Toggle secondary sidebar',
  'Clipboard history',
  'Keyboard shortcuts',
  'Save layout',
  'Reset layout (close all)',
  'Git fetch',
  'Git pull',
  'Git push',
  'Sign out',
];

const PANEL_IDS_BY_LABEL: Record<string, string> = {
  'Open Explorer': 'files',
  'Open Source Control': 'git',
  'Open Repository': 'github',
  'Open Diagram': 'flow',
  'Open Database': 'data',
  'Open Agent': 'agent',
  'Open Browser': 'browser',
  'Open Keychain': 'keychain',
  'Open Document': 'document',
  'Open Image': 'image',
  'Open Slide': 'slide',
  'Open Sheet': 'sheet',
  'Open Illustrator': 'illustrator',
  'Open Terminal': 'terminal',
  'Open Problems': 'problems',
  'Open Remote': 'remote',
  'Open Music': 'music',
  'Open Video': 'video',
  'Open Preferences': 'settings',
};

/** Ranking haystack exactly as CommandPalette builds it. */
function haystack(label: string): string {
  const panelId = PANEL_IDS_BY_LABEL[label];
  return panelId ? `${label} ${panelSearchAliases(panelId)}` : label;
}

const INTENTS: readonly (readonly [string, string])[] = [
  ['explorer', 'Open Explorer'],
  ['files', 'Open Explorer'],
  ['source control', 'Open Source Control'],
  ['git status', 'Open Source Control'],
  ['repository', 'Open Repository'],
  ['github', 'Open Repository'],
  ['diagram', 'Open Diagram'],
  ['database', 'Open Database'],
  ['sql', 'Open Database'],
  ['agent', 'Open Agent'],
  ['chat', 'Open Agent'],
  ['browser', 'Open Browser'],
  ['keychain', 'Open Keychain'],
  ['passwords', 'Open Keychain'],
  ['document', 'Open Document'],
  ['image', 'Open Image'],
  ['slide', 'Open Slide'],
  ['sheet', 'Open Sheet'],
  ['spreadsheet', 'Open Sheet'],
  ['illustrator', 'Open Illustrator'],
  ['terminal', 'Open Terminal'],
  ['console', 'Open Terminal'],
  ['problems', 'Open Problems'],
  ['remote', 'Open Remote'],
  ['blender', 'Open Blender'],
  ['kicad', 'Open KiCad'],
  ['cad', 'Open CAD'],
  ['music', 'Open Music'],
  ['video', 'Open Video'],
  ['preferences', 'Open Preferences'],
  ['settings', 'Open Preferences'],
  // One Settings app: appearance/theme/layout-editor words find it
  // through its search aliases, not separate panels.
  ['appearance', 'Open Preferences'],
  ['theme', 'Open Preferences'],
  ['layout editor', 'Open Preferences'],
  ['edit shell layout', 'Edit shell layout'],
  ['split right', 'Split right'],
  ['split below', 'Split below'],
  ['float', 'Float panel'],
  ['maximize', 'Maximize / restore panel'],
  ['close panel', 'Close active panel'],
  ['secondary panel', 'Toggle secondary panel'],
  ['secondary sidebar', 'Toggle secondary sidebar'],
  ['clipboard', 'Clipboard history'],
  ['shortcuts', 'Keyboard shortcuts'],
  ['keyboard', 'Keyboard shortcuts'],
  ['save layout', 'Save layout'],
  ['reset layout', 'Reset layout (close all)'],
  ['fetch', 'Git fetch'],
  ['pull', 'Git pull'],
  ['push', 'Git push'],
];

describe('palette intents', () => {
  test('the acceptance list covers 50 intents', () => {
    expect(INTENTS.length).toBe(50);
  });

  for (const [query, expected] of INTENTS) {
    test(`"${query}" tops with "${expected}"`, () => {
      const ranked = rankPaletteItems(LABELS, query, {}, (label) => label, haystack);
      expect(ranked[0]).toBe(expected);
    });
  }

  test('empty query suggests by frecency', () => {
    const usage = {
      'Open Terminal': { count: 30, lastUsedAt: Date.now() },
      'Open Explorer': { count: 2, lastUsedAt: Date.now() },
    };
    const ranked = rankPaletteItems(LABELS, '', usage, (label) => label, haystack);
    expect(ranked[0]).toBe('Open Terminal');
    expect(ranked[1]).toBe('Open Explorer');
  });
});
