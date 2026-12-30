import { describe, expect, test } from 'bun:test';
import { buildDiffTree } from '../../../packages/client/src/lib/build-diff-tree';
import { filterWhitespaceOnly } from '../../../packages/client/src/lib/filter-whitespace-only';
import { isCopilotLogin } from '../../../packages/client/src/lib/is-copilot-login';
import { isWhitespaceOnlyChange } from '../../../packages/client/src/lib/is-whitespace-only-change';
import { normaliseViewedState } from '../../../packages/client/src/lib/normalise-viewed-state';
import { parsePatch } from '../../../packages/client/src/lib/parse-patch';
import { splitRows } from '../../../packages/client/src/lib/split-rows';
import { viewedProgress } from '../../../packages/client/src/lib/viewed-progress';

const PATCH = [
  '@@ -1,4 +1,4 @@ function demo()',
  ' const a = 1;',
  '-const b = 2;',
  '+const b = 3;',
  '-  indented();',
  '+    indented();',
  ' return a;',
  '@@ -10,2 +10,3 @@',
  ' tail();',
  '+added();',
  '\\ No newline at end of file',
].join('\n');

describe('github diff engine', () => {
  test('parsePatch tracks old/new line numbers across hunks', () => {
    const hunks = parsePatch(PATCH);
    expect(hunks).toHaveLength(2);
    const lines = hunks[0]?.lines ?? [];
    expect(lines[1]).toMatchObject({ kind: 'context', oldLine: 1, newLine: 1 });
    expect(lines[2]).toMatchObject({ kind: 'delete', oldLine: 2, newLine: null });
    expect(lines[3]).toMatchObject({ kind: 'add', oldLine: null, newLine: 2 });
    expect(lines[6]).toMatchObject({ kind: 'context', oldLine: 4, newLine: 4 });
    expect(hunks[1]?.lines.at(-1)?.kind).toBe('meta');
    expect(parsePatch('')).toEqual([]);
  });

  test('splitRows pairs deletes with adds and flags whitespace-only pairs', () => {
    const [hunk] = parsePatch(PATCH);
    const rows = splitRows(hunk as NonNullable<typeof hunk>);
    const paired = rows.filter((row) => row.left?.kind === 'delete');
    expect(paired).toHaveLength(2);
    expect(paired[0]?.whitespaceOnly).toBe(false);
    expect(paired[1]?.whitespaceOnly).toBe(true);
    expect(rows[1]?.left).toBe(rows[1]?.right);
  });

  test('splitRows pads unbalanced runs', () => {
    const [hunk] = parsePatch(['@@ -1,1 +1,3 @@', '-old', '+new one', '+new two'].join('\n'));
    const rows = splitRows(hunk as NonNullable<typeof hunk>).filter(
      (row) => row.left?.kind !== 'hunk',
    );
    expect(rows).toHaveLength(2);
    expect(rows[1]?.left).toBeNull();
    expect(rows[1]?.right?.text).toBe('new two');
  });

  test('filterWhitespaceOnly drops reindented pairs, keeps real changes', () => {
    const [hunk] = parsePatch(PATCH);
    const kept = filterWhitespaceOnly(hunk as NonNullable<typeof hunk>);
    const texts = kept.map((line) => line.text);
    expect(texts).toContain('const b = 2;');
    expect(texts).toContain('const b = 3;');
    expect(texts.some((text) => text.includes('indented'))).toBe(false);
    expect(isWhitespaceOnlyChange('a  b', ' a b ')).toBe(true);
    expect(isWhitespaceOnlyChange('a b', 'a c')).toBe(false);
  });

  test('buildDiffTree nests folders first with rolled-up counts', () => {
    const tree = buildDiffTree([
      { filename: 'src/lib/a.ts', status: 'modified', additions: 3, deletions: 1 },
      { filename: 'src/b.ts', status: 'added', additions: 10, deletions: 0 },
      { filename: 'README.md', status: 'modified', additions: 1, deletions: 2 },
    ]);
    expect(tree.map((node) => node.name)).toEqual(['src', 'README.md']);
    expect(tree[0]?.additions).toBe(13);
    expect(tree[0]?.children.map((node) => node.name)).toEqual(['lib', 'b.ts']);
    expect(tree[0]?.children[0]?.children[0]?.file?.filename).toBe('src/lib/a.ts');
  });

  test('viewed progress and state normalisation', () => {
    expect(viewedProgress(['a', 'b', 'c'], { a: 'VIEWED', b: 'DISMISSED' })).toEqual({
      viewed: 2,
      total: 3,
      percent: 67,
    });
    expect(viewedProgress([], {})).toEqual({ viewed: 0, total: 0, percent: 100 });
    expect(normaliseViewedState('VIEWED')).toBe('VIEWED');
    expect(normaliseViewedState('junk')).toBe('UNVIEWED');
    expect(normaliseViewedState(undefined)).toBe('UNVIEWED');
  });

  test('copilot login detection', () => {
    expect(isCopilotLogin('Copilot')).toBe(true);
    expect(isCopilotLogin('copilot-swe-agent[bot]')).toBe(true);
    expect(isCopilotLogin('octocat')).toBe(false);
  });
});
