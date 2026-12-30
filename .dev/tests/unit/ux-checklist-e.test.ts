import { describe, expect, test } from 'bun:test';
import { nextDiagramSelection } from '@dockflow/plugin-diagram/functions/diagram/next-diagram-selection';
import { formatCountdown } from '@dockflow/plugin-keychain/functions/keychain-vault/format-countdown';
import { classifyDestructiveSql } from '../../../packages/client/src/lib/database/classify-destructive-sql';
import { rowsToCsv } from '../../../packages/client/src/lib/database/rows-to-csv';
import { canDropFileEntry } from '../../../plugins/explorer/functions/file-tree/can-drop-file-entry';
import { toggleFileSelection } from '../../../plugins/explorer/functions/file-tree/toggle-file-selection';
import { validateFileEntryName } from '../../../plugins/explorer/functions/file-tree/validate-file-entry-name';
import { nextSearchResultIndex } from '../../../plugins/explorer/functions/workspace-search/next-search-result-index';
import { validateCommitMessage } from '../../../plugins/git/functions/git/validate-commit-message';

describe('search keyboard navigation', () => {
  test('wraps both ends and starts from either end', () => {
    expect(nextSearchResultIndex(-1, 3, 1)).toBe(0);
    expect(nextSearchResultIndex(-1, 3, -1)).toBe(2);
    expect(nextSearchResultIndex(2, 3, 1)).toBe(0);
    expect(nextSearchResultIndex(0, 3, -1)).toBe(2);
    expect(nextSearchResultIndex(0, 0, 1)).toBe(-1);
  });
});

describe('file entry name validation', () => {
  test('accepts ordinary names', () => {
    expect(validateFileEntryName('notes.md')).toBeNull();
    expect(validateFileEntryName('.gitignore')).toBeNull();
    expect(validateFileEntryName('my folder')).toBeNull();
  });
  test('rejects separators, dot names, reserved and trailing dot/space', () => {
    expect(validateFileEntryName('')).not.toBeNull();
    expect(validateFileEntryName('..')).not.toBeNull();
    expect(validateFileEntryName('a/b')).not.toBeNull();
    expect(validateFileEntryName('a\\b')).not.toBeNull();
    expect(validateFileEntryName('CON.txt')).not.toBeNull();
    expect(validateFileEntryName('name.')).not.toBeNull();
    expect(validateFileEntryName('x'.repeat(256))).not.toBeNull();
  });
});

describe('file drag-drop validity', () => {
  test('allows moving into another folder and to root', () => {
    expect(canDropFileEntry('src/a.ts', 'docs').ok).toBe(true);
    expect(canDropFileEntry('src/a.ts', '').ok).toBe(true);
  });
  test('rejects self, descendant and same-folder drops with a reason', () => {
    expect(canDropFileEntry('src', 'src').ok).toBe(false);
    expect(canDropFileEntry('src', 'src/nested').reason).toContain('subfolder');
    expect(canDropFileEntry('src/a.ts', 'src').ok).toBe(false);
    expect(canDropFileEntry('a.ts', '').ok).toBe(false);
  });
});

describe('file multi-selection', () => {
  test('additive toggles, plain click selects only', () => {
    const two = toggleFileSelection(toggleFileSelection(new Set(), 'a', true), 'b', true);
    expect([...two].sort()).toEqual(['a', 'b']);
    expect([...toggleFileSelection(two, 'a', true)]).toEqual(['b']);
    expect([...toggleFileSelection(two, 'c', false)]).toEqual(['c']);
  });
});

describe('commit message validation', () => {
  test('empty blocks, well-formed passes clean', () => {
    expect(validateCommitMessage('  ').errors.length).toBe(1);
    expect(validateCommitMessage('fix: thing\n\nBody.')).toEqual({ errors: [], warnings: [] });
  });
  test('long subject, trailing period and missing blank line warn only', () => {
    const verdict = validateCommitMessage(`${'x'.repeat(80)}.\nBody`);
    expect(verdict.errors).toEqual([]);
    expect(verdict.warnings.length).toBe(3);
  });
});

describe('destructive SQL classification', () => {
  test('flags drop/truncate/unscoped delete+update/drop column', () => {
    expect(classifyDestructiveSql('DROP TABLE users;').summary).toBe('DROP TABLE users');
    expect(classifyDestructiveSql('truncate table logs').destructive).toBe(true);
    expect(classifyDestructiveSql('DELETE FROM users').summary).toContain('without WHERE');
    expect(classifyDestructiveSql('update users set x = 1').destructive).toBe(true);
    expect(classifyDestructiveSql('alter table t drop column c').destructive).toBe(true);
  });
  test('scoped writes and reads pass; keywords in strings/comments do not flag', () => {
    expect(classifyDestructiveSql('delete from users where id = 1').destructive).toBe(false);
    expect(classifyDestructiveSql("select 'drop table x'").destructive).toBe(false);
    expect(classifyDestructiveSql('-- drop table x\nselect 1').destructive).toBe(false);
    expect(classifyDestructiveSql('insert into t values (1)').destructive).toBe(false);
  });
});

describe('rows to CSV', () => {
  test('quotes commas/quotes/newlines, null is empty, objects are JSON', () => {
    const csv = rowsToCsv(
      ['id', 'name', 'meta'],
      [
        { id: 1, name: 'a,"b"', meta: { x: 1 } },
        { id: 2, name: null, meta: 'line\nbreak' },
      ],
    );
    expect(csv).toBe('id,name,meta\r\n1,"a,""b""","{""x"":1}"\r\n2,,"line\nbreak"');
  });
});

describe('countdown formatting', () => {
  test('seconds under a minute, m:ss above, clamped at zero', () => {
    expect(formatCountdown(45)).toBe('45s');
    expect(formatCountdown(125)).toBe('2:05');
    expect(formatCountdown(-3)).toBe('0s');
    expect(formatCountdown(59.2)).toBe('1:00');
  });
});

describe('diagram Tab cycling', () => {
  test('cycles and wraps in both directions', () => {
    expect(nextDiagramSelection(['a', 'b'], null, 1)).toBe('a');
    expect(nextDiagramSelection(['a', 'b'], null, -1)).toBe('b');
    expect(nextDiagramSelection(['a', 'b'], 'b', 1)).toBe('a');
    expect(nextDiagramSelection([], 'a', 1)).toBeNull();
  });
});
