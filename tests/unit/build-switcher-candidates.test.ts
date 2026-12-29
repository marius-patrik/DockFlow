import { describe, expect, test } from 'bun:test';
import { buildSwitcherCandidates } from '../../src/lib/switcher/build-switcher-candidates';

const base = {
  openIds: ['files', 'agent', 'editor:/a.ts'],
  mru: ['agent', 'editor:/a.ts', 'files'],
  activeId: 'agent',
  favourites: [] as string[],
  recentFiles: ['/a.ts', '/b.md', '/c.ts', '/b.md'],
  openFiles: ['/a.ts'],
  conversations: [
    { id: 7, title: 'Current chat' },
    { id: 3, title: 'Older chat' },
  ],
  selectedConversationId: 7,
};

describe('buildSwitcherCandidates (UX §2 closed recents)', () => {
  test('open panels in MRU order, then closed recent files and chats', () => {
    const rows = buildSwitcherCandidates(base);
    expect(rows.map((row) => row.id)).toEqual([
      'editor:/a.ts',
      'files',
      'file:/b.md',
      'file:/c.ts',
      'chat:3',
    ]);
    expect(rows[2]).toMatchObject({ kind: 'file', target: '/b.md', label: 'b.md' });
    expect(rows[4]).toMatchObject({ kind: 'chat', target: '3', label: 'Older chat' });
  });

  test('favourites pin first across open and closed, recents cap applies to the rest', () => {
    const rows = buildSwitcherCandidates({
      ...base,
      favourites: ['chat:3', 'files'],
      recentLimit: 1,
    });
    expect(rows.map((row) => row.id)).toEqual(['files', 'chat:3', 'editor:/a.ts', 'file:/b.md']);
  });

  test('no closed recents keeps the open-panel switcher exactly', () => {
    const rows = buildSwitcherCandidates({
      ...base,
      recentFiles: [],
      conversations: [],
      selectedConversationId: null,
    });
    expect(rows.map((row) => row.id)).toEqual(['editor:/a.ts', 'files']);
  });
});
