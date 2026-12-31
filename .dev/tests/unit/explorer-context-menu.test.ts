import { describe, expect, test } from 'bun:test';
import { explorerActionGroup } from '@dockflow/plugin-explorer/functions/file-tree/explorer-action-group';
import { customizeContextActions } from '@/lib/customize-context-actions';
import { dedupeContributionActions } from '@/lib/dedupe-contribution-actions';
import { groupContextActions } from '@/lib/group-context-actions';
import { parseContextMenuConfig } from '@/lib/parse-context-menu-config';
import type { ToolbarAction } from '@/lib/toolbar';

/** The Explorer file menu's action ids, in registration order. */
const FILE_ACTION_IDS = [
  'file.open',
  'file.open-in-music',
  'file.add-to-music-library',
  'file.new-file',
  'file.new-folder',
  'file.copy',
  'file.cut',
  'file.paste',
  'file.copy-path',
  'file.favourite',
  'file.tags',
  'file.rename',
  'file.delete',
];

const actions = (ids: string[]): ToolbarAction[] =>
  ids.map((id) => ({ id, label: id, group: explorerActionGroup(id) }));

describe('explorer context menu consolidation', () => {
  test('primary verbs stay top-level, secondary actions group into submenus', () => {
    const grouped = groupContextActions(actions(FILE_ACTION_IDS));
    expect(grouped.primary.map((action) => action.id)).toEqual([
      'file.open',
      'file.copy',
      'file.cut',
      'file.paste',
      'file.copy-path',
      'file.rename',
      'file.delete',
    ]);
    expect(grouped.groups.map((group) => [group.name, group.items.map((item) => item.id)])).toEqual(
      [
        ['Music', ['file.open-in-music', 'file.add-to-music-library']],
        ['New', ['file.new-file', 'file.new-folder']],
        ['Organize', ['file.favourite', 'file.tags']],
      ],
    );
    // Grouping, not removal: every action is still reachable.
    const reachable = [...grouped.primary, ...grouped.groups.flatMap((group) => group.items)].map(
      (action) => action.id,
    );
    expect(reachable.sort()).toEqual([...FILE_ACTION_IDS].sort());
  });

  test('bulk verbs are primary', () => {
    expect(explorerActionGroup('file.bulk-copy')).toBe('primary');
    expect(explorerActionGroup('file.bulk-cut')).toBe('primary');
    expect(explorerActionGroup('file.bulk-delete')).toBe('primary');
  });

  test('context-menu config regroups a secondary action back to primary', () => {
    const config = parseContextMenuConfig({
      version: 1,
      targets: { file: { groups: { 'file.new-file': 'primary', 'file.delete': 'Danger' } } },
    });
    const customized = customizeContextActions(actions(FILE_ACTION_IDS), 'file', config);
    const grouped = groupContextActions(customized);
    expect(grouped.primary.map((action) => action.id)).toContain('file.new-file');
    expect(grouped.groups.find((group) => group.name === 'Danger')?.items[0]?.id).toBe(
      'file.delete',
    );
  });

  test('panel contributions duplicating target actions are dropped, others kept', () => {
    const contributions: ToolbarAction[] = [
      { id: 'files.new-file', label: 'New file…' },
      { id: 'files.new-folder', label: 'New folder…' },
      { id: 'files.refresh', label: 'Refresh files' },
      { id: 'files.copy-branch', label: 'Copy branch name' },
    ];
    const target: ToolbarAction[] = [
      { id: 'file.new-file', label: 'New file' },
      { id: 'file.new-folder', label: 'New folder' },
      { id: 'file.copy', label: 'Copy' },
    ];
    expect(dedupeContributionActions(contributions, target).map((action) => action.id)).toEqual([
      'files.refresh',
      'files.copy-branch',
    ]);
  });
});
