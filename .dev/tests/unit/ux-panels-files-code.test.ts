import { describe, expect, test } from 'bun:test';
import { fileHoverPreviewLines } from '../../../plugins/explorer/functions/file-tree/file-hover-preview';
import { formatPreviewSize } from '../../../plugins/explorer/functions/file-tree/format-preview-size';
import { parseFileFavourites } from '../../../plugins/explorer/functions/file-tree/parse-file-favourites';
import { parseFileTags } from '../../../plugins/explorer/functions/file-tree/parse-file-tags';
import { resolveInlineEdit } from '../../../plugins/explorer/functions/file-tree/resolve-inline-edit';
import { setFileTags } from '../../../plugins/explorer/functions/file-tree/set-file-tags';
import { toggleFileFavourite } from '../../../plugins/explorer/functions/file-tree/toggle-file-favourite';
import { buildRebaseTodo } from '../../../plugins/git/functions/git/build-rebase-todo';
import { classifyGitConflict } from '../../../plugins/git/functions/git/classify-git-conflict';
import { commitGraphLanes } from '../../../plugins/git/functions/git/commit-graph-lanes';

describe('inline file editing', () => {
  test('valid rename trims and reports change', () => {
    expect(resolveInlineEdit('  notes.md ', 'old.md')).toEqual({
      ok: true,
      name: 'notes.md',
      unchanged: false,
    });
  });
  test('unchanged rename closes without a mutation', () => {
    expect(resolveInlineEdit('same.ts', 'same.ts')).toEqual({
      ok: true,
      name: 'same.ts',
      unchanged: true,
    });
  });
  test('invalid names explain themselves', () => {
    expect(resolveInlineEdit('a/b.ts').ok).toBe(false);
    expect(resolveInlineEdit('').ok).toBe(false);
    expect(resolveInlineEdit('CON').ok).toBe(false);
  });
});

describe('hover preview', () => {
  test('file preview names path, type, size, git state, tags, favourite', () => {
    const lines = fileHoverPreviewLines(
      {
        name: 'app.tsx',
        path: 'packages/client/src/app.tsx',
        type: 'file',
        size: 2048,
        modifiedAt: '2026-12-29T00:00:00Z',
        gitStatus: 'M',
        tags: ['ui'],
        favourite: true,
      },
      'en-GB',
    );
    expect(lines[0]).toBe('packages/client/src/app.tsx');
    expect(lines[1]).toBe('TSX file · 2.0 KB');
    expect(lines).toContain('Git: modified');
    expect(lines).toContain('Tags: ui');
    expect(lines).toContain('Favourite');
  });
  test('sizes format across units', () => {
    expect(formatPreviewSize(512)).toBe('512 B');
    expect(formatPreviewSize(1536)).toBe('1.5 KB');
    expect(formatPreviewSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('favourites and tags settings', () => {
  test('favourites parse defensively and toggle', () => {
    expect(parseFileFavourites('["a.ts","a.ts",3,""]')).toEqual(['a.ts']);
    expect(parseFileFavourites('not json')).toEqual([]);
    expect(toggleFileFavourite(['a.ts'], 'b.ts')).toEqual(['a.ts', 'b.ts']);
    expect(toggleFileFavourite(['a.ts', 'b.ts'], 'a.ts')).toEqual(['b.ts']);
  });
  test('tags parse and set with dedupe and clearing', () => {
    expect(parseFileTags('{"a.ts":[" ui ","ui",""]}')).toEqual({ 'a.ts': ['ui'] });
    expect(setFileTags({}, 'a.ts', 'ui, Core, ui')).toEqual({ 'a.ts': ['ui', 'Core'] });
    expect(setFileTags({ 'a.ts': ['ui'] }, 'a.ts', '  ')).toEqual({});
  });
});

describe('commit graph lanes', () => {
  test('linear history is one lane', () => {
    const rows = commitGraphLanes([
      { hash: 'c', parents: ['b'] },
      { hash: 'b', parents: ['a'] },
      { hash: 'a', parents: [] },
    ]);
    expect(rows.map((row) => row.lane)).toEqual([0, 0, 0]);
    expect(rows.map((row) => row.laneCount)).toEqual([1, 1, 1]);
  });
  test('merge opens a lane that closes at the base', () => {
    const rows = commitGraphLanes([
      { hash: 'm', parents: ['a', 'b'] },
      { hash: 'b', parents: ['base'] },
      { hash: 'a', parents: ['base'] },
      { hash: 'base', parents: [] },
    ]);
    expect(rows[0]?.mergeLanes).toEqual([1]);
    expect(rows[0]?.laneCount).toBe(2);
    expect(rows[2]?.parentLane).toBe(1);
    expect(rows[3]?.lane).toBe(1);
  });
});

describe('interactive rebase todo', () => {
  test('pick/drop/squash/reword compose an editor-free todo', () => {
    const todo = buildRebaseTodo([
      { hash: 'aaaaaaa', action: 'pick' },
      { hash: 'bbbbbbb', action: 'squash' },
      { hash: 'ccccccc', action: 'reword', message: "it's fixed" },
      { hash: 'ddddddd', action: 'drop' },
    ]);
    expect(todo).toContain('pick aaaaaaa');
    expect(todo).toContain('squash bbbbbbb');
    expect(todo).toContain("exec git commit --amend -m 'it'\\''s fixed'");
    expect(todo).toContain('drop ddddddd');
  });
  test('impossible plans refuse', () => {
    expect(buildRebaseTodo([])).toBeNull();
    expect(buildRebaseTodo([{ hash: 'aaaaaaa', action: 'drop' }])).toBeNull();
    expect(buildRebaseTodo([{ hash: 'aaaaaaa', action: 'squash' }])).toBeNull();
    expect(buildRebaseTodo([{ hash: 'aaaaaaa', action: 'reword' }])).toBeNull();
    expect(buildRebaseTodo([{ hash: 'nope!', action: 'pick' }])).toBeNull();
  });
});

describe('conflict guidance', () => {
  test('conflicts name the next step', () => {
    expect(classifyGitConflict('CONFLICT (content): Merge conflict in a.ts')).toContain('stage it');
    expect(
      classifyGitConflict('error: Your local changes would be overwritten by checkout'),
    ).toContain('stash');
    expect(classifyGitConflict('! [rejected] main -> main (non-fast-forward)')).toContain(
      'pull first',
    );
    expect(classifyGitConflict('fatal: not a git repository')).toBeNull();
  });
});
