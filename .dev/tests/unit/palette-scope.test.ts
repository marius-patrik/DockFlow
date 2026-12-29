import { describe, expect, test } from 'bun:test';
import { nextPaletteScope } from '../../../packages/client/src/lib/palette/next-palette-scope';
import { paletteScopeCounts } from '../../../packages/client/src/lib/palette/palette-scope-counts';
import { scopeShowsGroup } from '../../../packages/client/src/lib/palette/scope-shows-group';

describe('palette scope chips', () => {
  test('all scope shows every group', () => {
    expect(scopeShowsGroup('all', 'files')).toBe(true);
    expect(scopeShowsGroup('all', 'help')).toBe(true);
    expect(scopeShowsGroup('all', 'panel-actions')).toBe(true);
  });

  test('commands scope carries layout, profiles, git and account actions', () => {
    expect(scopeShowsGroup('commands', 'commands')).toBe(true);
    expect(scopeShowsGroup('commands', 'layout')).toBe(true);
    expect(scopeShowsGroup('commands', 'profiles')).toBe(true);
    expect(scopeShowsGroup('commands', 'git')).toBe(true);
    expect(scopeShowsGroup('commands', 'account')).toBe(true);
    expect(scopeShowsGroup('commands', 'files')).toBe(false);
  });

  test('single-kind scopes show exactly their group', () => {
    expect(scopeShowsGroup('files', 'files')).toBe(true);
    expect(scopeShowsGroup('files', 'panels')).toBe(false);
    expect(scopeShowsGroup('settings', 'settings')).toBe(true);
    expect(scopeShowsGroup('help', 'help')).toBe(true);
    expect(scopeShowsGroup('panels', 'panels')).toBe(true);
    expect(scopeShowsGroup('conversations', 'conversations')).toBe(true);
    expect(scopeShowsGroup('conversations', 'files')).toBe(false);
    expect(scopeShowsGroup('tables', 'tables')).toBe(true);
    expect(scopeShowsGroup('tables', 'files')).toBe(false);
    expect(scopeShowsGroup('all', 'tables')).toBe(true);
    expect(scopeShowsGroup('history', 'history')).toBe(true);
    expect(scopeShowsGroup('history', 'files')).toBe(false);
    expect(scopeShowsGroup('all', 'history')).toBe(true);
  });

  test('tab cycling wraps in both directions', () => {
    expect(nextPaletteScope('all', 1)).toBe('commands');
    expect(nextPaletteScope('help', 1)).toBe('all');
    expect(nextPaletteScope('files', 1)).toBe('conversations');
    expect(nextPaletteScope('conversations', 1)).toBe('tables');
    expect(nextPaletteScope('tables', 1)).toBe('history');
    expect(nextPaletteScope('history', 1)).toBe('settings');
    expect(nextPaletteScope('all', -1)).toBe('help');
    expect(nextPaletteScope('files', -1)).toBe('panels');
  });

  test('counts sum per scope and all is the total', () => {
    const counts = paletteScopeCounts({
      commands: 3,
      layout: 2,
      git: 1,
      panels: 4,
      files: 5,
      settings: 2,
      help: 1,
      conversations: 2,
      tables: 3,
      history: 4,
    });
    expect(counts.commands).toBe(6);
    expect(counts.panels).toBe(4);
    expect(counts.files).toBe(5);
    expect(counts.conversations).toBe(2);
    expect(counts.tables).toBe(3);
    expect(counts.history).toBe(4);
    expect(counts.all).toBe(27);
  });
});
