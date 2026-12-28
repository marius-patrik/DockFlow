import { describe, expect, test } from 'bun:test';
import { classifyGitHubState } from '../../src/lib/panel-ux/classify-github-state';
import { classifySqlRisk } from '../../src/lib/panel-ux/classify-sql-risk';
import { countdownSeconds } from '../../src/lib/panel-ux/countdown-seconds';
import { diagramSnapGuides } from '../../src/lib/panel-ux/diagram-snap-guides';
import { filterTabsByQuery } from '../../src/lib/panel-ux/filter-tabs-by-query';
import { nextDiagramSelection } from '../../src/lib/panel-ux/next-diagram-selection';
import { sqlRowCountPreview } from '../../src/lib/panel-ux/sql-row-count-preview';
import { tabHoverPreview } from '../../src/lib/panel-ux/tab-hover-preview';
import { terminalFindMatches } from '../../src/lib/panel-ux/terminal-find-matches';
import { terminalLinkRanges } from '../../src/lib/panel-ux/terminal-link-ranges';

describe('panel UX helpers (§20)', () => {
  test('tab hover preview carries title, path and dirty state', () => {
    expect(
      tabHoverPreview({
        label: 'app.ts',
        path: 'src/app.ts',
        dirty: true,
        unsavedLabel: 'Unsaved',
      }),
    ).toBe('app.ts\nsrc/app.ts\nUnsaved');
    expect(
      tabHoverPreview({ label: 'Files', path: null, dirty: false, unsavedLabel: 'Unsaved' }),
    ).toBe('Files');
  });

  test('tab overflow search is diacritics-insensitive', () => {
    const tabs = [
      { id: 'editor:src/příliš.ts', title: 'příliš.ts' },
      { id: 'terminal', title: 'Terminal' },
    ];
    expect(filterTabsByQuery(tabs, 'prilis').map((tab) => tab.id)).toEqual([
      'editor:src/příliš.ts',
    ]);
    expect(filterTabsByQuery(tabs, '')).toHaveLength(2);
  });

  test('GitHub state distinguishes offline, rate-limited and ok', () => {
    expect(classifyGitHubState({ online: false })).toBe('offline');
    expect(classifyGitHubState({ online: true, coreRemaining: 0 })).toBe('rate-limited');
    expect(classifyGitHubState({ online: true, errorMessage: 'API rate limit exceeded' })).toBe(
      'rate-limited',
    );
    expect(classifyGitHubState({ online: true, errorMessage: 'Failed to fetch' })).toBe('offline');
    expect(classifyGitHubState({ online: true, coreRemaining: 42 })).toBe('ok');
  });

  test('terminal find reports every match position', () => {
    expect(terminalFindMatches(['Error: boom', 'no error here'], 'error')).toEqual([
      { line: 0, column: 0, length: 5 },
      { line: 1, column: 3, length: 5 },
    ]);
    expect(terminalFindMatches(['x'], '')).toEqual([]);
  });

  test('terminal links trim trailing punctuation', () => {
    expect(terminalLinkRanges('see https://example.com/a. done')).toEqual([
      { start: 4, end: 25, url: 'https://example.com/a' },
    ]);
  });

  test('countdown clamps at zero and rounds up', () => {
    expect(countdownSeconds(10_500, 10_000)).toBe(1);
    expect(countdownSeconds(9_000, 10_000)).toBe(0);
  });

  test('diagram snap guides fire on aligned edges and centres', () => {
    const guides = diagramSnapGuides({ x: 100, y: 50, width: 40, height: 20 }, [
      { x: 100, y: 200, width: 80, height: 20 },
    ]);
    expect(guides).toContainEqual({ axis: 'x', position: 100 });
    expect(guides).toContainEqual({ axis: 'x', position: 140 });
  });

  test('diagram selection cycles and wraps both ways', () => {
    expect(nextDiagramSelection(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(nextDiagramSelection(['a', 'b', 'c'], 'a', -1)).toBe('c');
    expect(nextDiagramSelection(['a', 'b'], null, 1)).toBe('a');
    expect(nextDiagramSelection([], null, 1)).toBeNull();
  });

  test('destructive SQL is named before it runs (TODO row 61)', () => {
    expect(classifySqlRisk('drop table users;').level).toBe('destructive');
    expect(classifySqlRisk('DELETE FROM users').reasons).toEqual([
      'DELETE without WHERE affects every row',
    ]);
    expect(classifySqlRisk('update users set name = name').level).toBe('destructive');
    expect(classifySqlRisk('select 1; truncate audit_log').level).toBe('destructive');
    expect(
      classifySqlRisk('with gone as (delete from t returning id) select * from gone').level,
    ).toBe('destructive');
  });

  test('scoped writes and reads run without a prompt', () => {
    expect(classifySqlRisk('delete from users where id = 1').level).toBe('write');
    expect(classifySqlRisk("update users set name='x' where id=1").level).toBe('write');
    expect(classifySqlRisk('insert into t values (1)').level).toBe('write');
    expect(classifySqlRisk('select update, delete from t').level).toBe('read');
    expect(classifySqlRisk("select 'drop table users' -- delete").level).toBe('read');
  });

  test('destructive SQL preview counts every named table, safely quoted', () => {
    expect(sqlRowCountPreview('delete from public.users', 'postgres')).toEqual([
      { table: 'public.users', countSql: 'select count(*) as total from "public"."users"' },
    ]);
    expect(
      sqlRowCountPreview('truncate table audit_log, sessions; drop table if exists old', 'mysql'),
    ).toEqual([
      { table: 'audit_log', countSql: 'select count(*) as total from `audit_log`' },
      { table: 'sessions', countSql: 'select count(*) as total from `sessions`' },
      { table: 'old', countSql: 'select count(*) as total from `old`' },
    ]);
    expect(sqlRowCountPreview('update "order items" set x = 1', 'sqlite')).toEqual([
      { table: 'order items', countSql: 'select count(*) as total from "order items"' },
    ]);
    expect(sqlRowCountPreview("select 'delete from users' -- drop table t", 'postgres')).toEqual(
      [],
    );
    expect(sqlRowCountPreview('delete from t; delete from t', 'postgres')).toHaveLength(1);
  });
});
