import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { CONTEXTUAL_HELP_TOPICS } from '../../../packages/client/src/lib/help/contextual-help';
import { buildHelpSearchIndex } from '../../../packages/client/src/lib/help-search/build-help-search-index';
import { parsePrdHelpCorpus } from '../../../packages/client/src/lib/help-search/parse-prd-help-corpus';
import { PRD_HELP_CORPUS } from '../../../packages/client/src/lib/help-search/prd-help-corpus';
import { searchHelpEntries } from '../../../packages/client/src/lib/help-search/search-help-entries';

const STRINGS: Record<string, string> = {
  'help.subtitle': 'Tour, setup, what is new, and reporting a problem.',
  'help.reportBody': 'Preview the diagnostics bundle before sharing it.',
  'help.section.context': 'This panel',
  'help.section.tour': 'Guided tour',
  'help.section.setup': 'Setup checklist',
  'help.section.whats-new': "What's new",
  'help.section.about': 'About',
  'help.section.report': 'Report a problem',
  'help.section.docs': 'Docs',
  'help.context.keychain.title': 'Keychain vault',
  'help.context.keychain.summary': 'Passwords encrypted on this device.',
  'help.context.keychain.point1': 'Unlock with your vault password.',
  'help.context.keychain.point2': 'Passkeys sign in without a password.',
  'help.context.keychain.point3': 'Password health flags reused passwords.',
  'help.context.data.title': 'Database',
  'help.context.data.summary': 'PostgreSQL, MySQL and SQLite.',
  'help.context.data.point1': 'The SQL console starts read-only.',
  'help.context.data.point2': 'Edit cells inline.',
  'help.context.data.point3': 'SSH host re-points loopback connections.',
  'help.context.flow.title': 'Diagram',
  'help.context.flow.summary': 'Flowcharts with Mermaid kept in sync.',
  'help.context.flow.point1': 'Drag shapes from the palette.',
  'help.context.flow.point2': 'Edit as Mermaid text.',
  'help.context.flow.point3': 'Export as an image.',
  'help.context.settings.title': 'Profiles and settings',
  'help.context.settings.summary': 'A profile is a whole look and layout.',
  'help.context.settings.point1': 'Each profile remembers its settings.',
  'help.context.settings.point2': 'Stack theme layers.',
  'help.context.settings.point3': 'Right-click any shell element.',
  'help.tourPaletteTitle': 'Command palette',
  'help.tourPaletteBody': 'Every panel is one search away.',
  'help.tourContextTitle': 'Context menus',
  'help.tourContextBody': 'Right-click anything.',
  'help.tourProfilesTitle': 'Profiles',
  'help.tourProfilesBody': 'Switch the whole look.',
  'help.tourHostsTitle': 'SSH hosts',
  'help.tourHostsBody': 'Point the workspace at your Mac.',
  keyboardShortcuts: 'Keyboard shortcuts',
  keyboardShortcutsHint: 'Current bindings, including your changes.',
};

const index = buildHelpSearchIndex((key) => STRINGS[key] ?? key);

describe('help search index', () => {
  test('covers sections, topics, tour, whats-new and shortcuts', () => {
    const sections = new Set(index.map((entry) => entry.section));
    expect(sections).toEqual(
      new Set(['context', 'tour', 'setup', 'whats-new', 'docs', 'about', 'report', 'shortcuts']),
    );
    expect(index.filter((entry) => entry.panelId)).toHaveLength(CONTEXTUAL_HELP_TOPICS.length);
    expect(new Set(index.map((entry) => entry.id)).size).toBe(index.length);
    expect(index.filter((entry) => entry.section === 'context').map((entry) => entry.id)).toEqual([
      'help-section-context',
      ...CONTEXTUAL_HELP_TOPICS.map((topic) => `help-topic-${topic.panelId}`),
    ]);
  });

  test('PRD corpus entries land in the docs section', () => {
    const docs = index.filter((entry) => entry.section === 'docs');
    expect(docs.length).toBe(PRD_HELP_CORPUS.length + 1);
    expect(searchHelpEntries(index, 'scope boundaries')[0]?.section).toBe('docs');
    expect(searchHelpEntries(index, 'documentation')[0]?.section).toBe('docs');
  });

  test('shipped PRD corpus matches the current PRD', () => {
    expect(PRD_HELP_CORPUS).toEqual(parsePrdHelpCorpus(readFileSync('.agents/PRD.md', 'utf8')));
  });

  test('contextual topics carry their panel destination', () => {
    const keychain = index.find((entry) => entry.id === 'help-topic-keychain');
    expect(keychain?.section).toBe('context');
    expect(keychain?.panelId).toBe('keychain');
    const terminal = index.find((entry) => entry.id === 'help-topic-terminal');
    expect(terminal?.section).toBe('context');
    expect(terminal?.panelId).toBe('terminal');
  });
});

describe('searchHelpEntries', () => {
  test('keyword synonym finds Report a problem', () => {
    expect(searchHelpEntries(index, 'bug')[0]?.section).toBe('report');
  });

  test('title match outranks body mentions', () => {
    expect(searchHelpEntries(index, 'vault')[0]?.id).toBe('help-topic-keychain');
    expect(searchHelpEntries(index, 'ssh')[0]?.id).toBe('help-tour-hosts');
  });

  test('diacritics-folded query still matches', () => {
    const entries = [
      {
        id: 'x',
        title: 'Průzkumník souborů',
        body: '',
        keywords: '',
        section: 'tour' as const,
      },
    ];
    expect(searchHelpEntries(entries, 'pruzkumnik')).toHaveLength(1);
  });

  test('empty query returns nothing and limit is respected', () => {
    expect(searchHelpEntries(index, '   ')).toEqual([]);
    expect(searchHelpEntries(index, 'e', 3).length).toBeLessThanOrEqual(3);
    expect(searchHelpEntries(index, 'zzzzqqqq')).toEqual([]);
  });
});

describe('parsePrdHelpCorpus', () => {
  test('headings become entries with lead paragraphs, duplicates merged', () => {
    const entries = parsePrdHelpCorpus(
      '# Title\n\n## 1. Vision\n\nOne **workspace** for anyone.\n\n### 5.1 Files — done\n\nFile tree.\n\n### 5.1 Files — partial\n\nDuplicate fragment.\n\n## 2. Users\n\nOperator context.\n',
    );
    expect(entries).toEqual([
      { title: '1. Vision', body: 'One workspace for anyone.' },
      { title: '5.1 Files', body: 'File tree.' },
    ]);
  });
});
