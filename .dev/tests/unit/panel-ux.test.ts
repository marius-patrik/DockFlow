import { describe, expect, test } from 'bun:test';
import { nextDiagramSelection } from '@dockflow/plugin-diagram/functions/diagram/next-diagram-selection';
import { appendDictation } from '../../../packages/client/src/lib/panel-ux/append-dictation';
import { branchTitle } from '../../../packages/client/src/lib/panel-ux/branch-title';
import { buildErDiagram } from '../../../packages/client/src/lib/panel-ux/build-er-diagram';
import { classifyGitHubState } from '../../../packages/client/src/lib/panel-ux/classify-github-state';
import { classifySqlRisk } from '../../../packages/client/src/lib/panel-ux/classify-sql-risk';
import { conversationExportFilename } from '../../../packages/client/src/lib/panel-ux/conversation-export-filename';
import { conversationMarkdown } from '../../../packages/client/src/lib/panel-ux/conversation-markdown';
import { countdownSeconds } from '../../../packages/client/src/lib/panel-ux/countdown-seconds';
import { dictationLocale } from '../../../packages/client/src/lib/panel-ux/dictation-locale';
import { diffRows } from '../../../packages/client/src/lib/panel-ux/diff-rows';
import { erEdges } from '../../../packages/client/src/lib/panel-ux/er-edges';
import { exportProgress } from '../../../packages/client/src/lib/panel-ux/export-progress';
import { exportScheduleDue } from '../../../packages/client/src/lib/panel-ux/export-schedule-due';
import { exportScheduleNextRun } from '../../../packages/client/src/lib/panel-ux/export-schedule-next-run';
import { filterSchemaEntries } from '../../../packages/client/src/lib/panel-ux/filter-schema-entries';
import { filterTabsByQuery } from '../../../packages/client/src/lib/panel-ux/filter-tabs-by-query';
import {
  formatRowCopy,
  ROW_COPY_FORMATS,
} from '../../../packages/client/src/lib/panel-ux/format-row-copy';
import { formatRowsExport } from '../../../packages/client/src/lib/panel-ux/format-rows-export';
import { githubCreatePrefill } from '../../../packages/client/src/lib/panel-ux/github-create-prefill';
import { githubQuotaNotice } from '../../../packages/client/src/lib/panel-ux/github-quota-notice';
import { gridCellTarget } from '../../../packages/client/src/lib/panel-ux/grid-cell-target';
import { groupConversations } from '../../../packages/client/src/lib/panel-ux/group-conversations';
import { loadQueryHistoryStore } from '../../../packages/client/src/lib/panel-ux/load-query-history-store';
import { nextGridCell } from '../../../packages/client/src/lib/panel-ux/next-grid-cell';
import { nextTriageIndex } from '../../../packages/client/src/lib/panel-ux/next-triage-index';
import { panelIconId } from '../../../packages/client/src/lib/panel-ux/panel-icon-id';
import { parseExportSchedules } from '../../../packages/client/src/lib/panel-ux/parse-export-schedules';
import { parseForeignKey } from '../../../packages/client/src/lib/panel-ux/parse-foreign-key';
import { parseQueryHistoryStore } from '../../../packages/client/src/lib/panel-ux/parse-query-history-store';
import {
  parseSavedThreadFilters,
  type SavedThreadFilter,
} from '../../../packages/client/src/lib/panel-ux/parse-saved-thread-filters';
import { permissionOptionScope } from '../../../packages/client/src/lib/panel-ux/permission-option-scope';
import { recordQueryRun } from '../../../packages/client/src/lib/panel-ux/record-query-run';
import { removeExportSchedule } from '../../../packages/client/src/lib/panel-ux/remove-export-schedule';
import { removeSavedQuery } from '../../../packages/client/src/lib/panel-ux/remove-saved-query';
import { removeSavedThreadFilter } from '../../../packages/client/src/lib/panel-ux/remove-saved-thread-filter';
import { rowsExportFileName } from '../../../packages/client/src/lib/panel-ux/rows-export-file-name';
import { saveQueryHistoryStore } from '../../../packages/client/src/lib/panel-ux/save-query-history-store';
import { savedQueryName } from '../../../packages/client/src/lib/panel-ux/saved-query-name';
import { sqlRowCountPreview } from '../../../packages/client/src/lib/panel-ux/sql-row-count-preview';
import { suggestedPrompts } from '../../../packages/client/src/lib/panel-ux/suggested-prompts';
import { tabHoverPreview } from '../../../packages/client/src/lib/panel-ux/tab-hover-preview';
import { terminalFindMatches } from '../../../packages/client/src/lib/panel-ux/terminal-find-matches';
import { terminalLinkRanges } from '../../../packages/client/src/lib/panel-ux/terminal-link-ranges';
import { upsertExportSchedule } from '../../../packages/client/src/lib/panel-ux/upsert-export-schedule';
import { upsertSavedQuery } from '../../../packages/client/src/lib/panel-ux/upsert-saved-query';
import { upsertSavedThreadFilter } from '../../../packages/client/src/lib/panel-ux/upsert-saved-thread-filter';
import { wholeTableExportFileName } from '../../../packages/client/src/lib/panel-ux/whole-table-export-file-name';
import { diagramSnapGuides } from '../../../plugins/diagram/functions/diagram-snap-guides';

describe('panel UX helpers (§20)', () => {
  test('triage keys move, clamp at ends, jump Home/End', () => {
    expect(nextTriageIndex(0, 5, 'j')).toBe(1);
    expect(nextTriageIndex(4, 5, 'ArrowDown')).toBe(4);
    expect(nextTriageIndex(2, 5, 'k')).toBe(1);
    expect(nextTriageIndex(0, 5, 'ArrowUp')).toBe(0);
    expect(nextTriageIndex(3, 5, 'Home')).toBe(0);
    expect(nextTriageIndex(1, 5, 'End')).toBe(4);
    expect(nextTriageIndex(9, 5, 'k')).toBe(3);
    expect(nextTriageIndex(0, 0, 'j')).toBeNull();
    expect(nextTriageIndex(0, 5, 'x')).toBeNull();
  });

  test('create-from-context prefill references the source thread', () => {
    const labels = {
      followUpTitle: (title: string) => `Follow-up: ${title}`,
      referenceBody: (reference: string, url: string) => `Follow-up to ${reference} (${url}).`,
    };
    expect(
      githubCreatePrefill({
        sourceKind: 'pull',
        repo: 'octo/widgets',
        number: 42,
        title: '  Fix   crash ',
        ...labels,
      }),
    ).toEqual({
      kind: 'issue',
      title: 'Follow-up: Fix crash',
      body: 'Follow-up to #42 (https://github.com/octo/widgets/pull/42).\n\n',
    });
    const long = githubCreatePrefill({
      sourceKind: 'issue',
      repo: 'octo/widgets',
      number: 7,
      title: 'x'.repeat(300),
      ...labels,
    });
    expect(long.title.length).toBe(200);
    expect(long.title.startsWith('Follow-up: xxx')).toBe(true);
    expect(long.body).toContain('https://github.com/octo/widgets/issues/7');
  });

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
    // Every glyph state on the strip is named in the preview.
    expect(
      tabHoverPreview({
        label: 'app.ts',
        path: 'src/app.ts',
        dirty: true,
        unsavedLabel: 'Unsaved changes',
        pinned: true,
        pinnedLabel: 'Pinned',
        readonly: true,
        readonlyLabel: 'Read-only',
        preview: true,
        previewLabel: 'Preview — double-click to keep open',
      }),
    ).toBe(
      'app.ts\nsrc/app.ts\nUnsaved changes · Pinned · Read-only · Preview — double-click to keep open',
    );
    // A fully visible label is not repeated: only the added
    // information remains, and a plain tab gets no tooltip at all.
    expect(
      tabHoverPreview({
        label: 'app.ts',
        labelVisible: true,
        path: 'src/app.ts',
        dirty: true,
        unsavedLabel: 'Unsaved',
      }),
    ).toBe('src/app.ts\nUnsaved');
    expect(
      tabHoverPreview({
        label: 'Files',
        labelVisible: true,
        path: null,
        dirty: false,
        unsavedLabel: 'Unsaved',
      }),
    ).toBe('');
  });

  test('panel icon id maps dynamic panels to their panel glyph', () => {
    expect(panelIconId('terminal:2')).toBe('terminal');
    expect(panelIconId('browser:abc')).toBe('browser');
    expect(panelIconId('document:notes.md')).toBe('document');
    expect(panelIconId('pdf:paper.pdf')).toBe('document');
    expect(panelIconId('editor')).toBe('document');
    expect(panelIconId('files')).toBe('files');
    expect(panelIconId('agent')).toBe('agent');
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

  test('schema search matches tokens across name and type, folded', () => {
    const entries = [
      { name: 'user_accounts', type: 'table' },
      { name: 'příliš_žluťoučký', type: 'table' },
      { name: 'active_users', type: 'view' },
    ];
    expect(filterSchemaEntries(entries, 'user accounts').map((e) => e.name)).toEqual([
      'user_accounts',
    ]);
    expect(filterSchemaEntries(entries, 'prilis zlutoucky').map((e) => e.name)).toEqual([
      'příliš_žluťoučký',
    ]);
    expect(filterSchemaEntries(entries, 'view').map((e) => e.name)).toEqual(['active_users']);
    expect(filterSchemaEntries(entries, '  ')).toHaveLength(3);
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

  test('GitHub quota notice names exhausted quotas and the last reset', () => {
    const notice = githubQuotaNotice({
      core: { limit: 5000, remaining: 120, resetAt: '2026-12-28T23:00:00.000Z' },
      search: { limit: 30, remaining: 0, resetAt: '2026-12-28T22:45:00.000Z' },
      graphql: { limit: 5000, remaining: 0, resetAt: '2026-12-28T23:30:00.000Z' },
    });
    expect(notice.exhausted).toEqual(['search', 'graphql']);
    expect(notice.resetsAt).toBe('2026-12-28T23:30:00.000Z');
    expect(githubQuotaNotice({ core: { limit: 0, remaining: 0, resetAt: '' } })).toEqual({
      exhausted: [],
      resetsAt: null,
    });
    expect(githubQuotaNotice(undefined)).toEqual({ exhausted: [], resetsAt: null });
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

  test('query history dedupes re-runs to the front and caps', () => {
    let history = recordQueryRun([], { sql: 'select 1', connectionId: 1, ranAt: 1, ok: true });
    history = recordQueryRun(history, { sql: 'select 2', connectionId: 1, ranAt: 2, ok: false });
    history = recordQueryRun(history, { sql: ' select 1 ', connectionId: 1, ranAt: 3, ok: true });
    expect(history.map((entry) => entry.sql)).toEqual(['select 1', 'select 2']);
    expect(history[0]?.ranAt).toBe(3);
    const otherConnection = recordQueryRun(history, {
      sql: 'select 1',
      connectionId: 2,
      ranAt: 4,
      ok: true,
    });
    expect(otherConnection).toHaveLength(3);
    let capped = otherConnection;
    for (let i = 0; i < 60; i += 1) {
      capped = recordQueryRun(capped, { sql: `select ${i}`, connectionId: 1, ranAt: i, ok: true });
    }
    expect(capped).toHaveLength(50);
    expect(capped[0]?.sql).toBe('select 59');
  });

  test('saved queries name, refresh and suffix collisions', () => {
    expect(savedQueryName('-- note\nselect * from users;')).toBe('select * from users');
    let saved = upsertSavedQuery([], 'select * from users', 1, 1);
    saved = upsertSavedQuery(saved, 'select * from users where id = 1', 1, 2);
    expect(saved.map((entry) => entry.name)).toEqual([
      'select * from users where id = 1',
      'select * from users',
    ]);
    saved = upsertSavedQuery(saved, 'select * from users', 1, 3);
    expect(saved).toHaveLength(2);
    expect(saved[0]?.savedAt).toBe(3);
    const colliding = upsertSavedQuery(saved, 'select * from users', 2, 4);
    expect(colliding[0]?.name).toBe('select * from users (2)');
    expect(removeSavedQuery(colliding, 'select * from users (2)')).toHaveLength(2);
  });

  test('query history store parses defensively and round-trips storage', () => {
    expect(
      parseQueryHistoryStore({
        history: [{ sql: 'select 1', connectionId: 1, ranAt: 5, ok: true }, { sql: '' }, 'junk'],
        saved: [{ name: 'q', sql: 'select 2', connectionId: null, savedAt: 6 }, { name: 'x' }],
      }),
    ).toEqual({
      history: [{ sql: 'select 1', connectionId: 1, ranAt: 5, ok: true }],
      saved: [{ name: 'q', sql: 'select 2', connectionId: null, savedAt: 6 }],
    });
    const backing = new Map<string, string>();
    const storage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => backing.set(key, value),
      removeItem: (key: string) => backing.delete(key),
    };
    const store = {
      history: [{ sql: 'select 1', connectionId: 1, ranAt: 5, ok: true }],
      saved: [{ name: 'q', sql: 'select 2', connectionId: null, savedAt: 6 }],
    };
    saveQueryHistoryStore(store, storage);
    expect(loadQueryHistoryStore(storage)).toEqual(store);
    saveQueryHistoryStore({ history: [], saved: [] }, storage);
    expect(loadQueryHistoryStore(storage)).toEqual({ history: [], saved: [] });
  });

  test('row copy formats carry the grid columns in order', () => {
    const columns = ['id', 'name', 'note', 'meta'];
    const row = { id: 7, name: 'a, "b"', note: null, meta: { ok: true }, hidden: 'x' };
    expect(ROW_COPY_FORMATS).toEqual(['tsv', 'csv', 'json', 'markdown']);
    expect(formatRowCopy(columns, row, 'tsv')).toBe('7\ta, "b"\tNULL\t{"ok":true}');
    expect(formatRowCopy(columns, row, 'csv')).toBe(
      'id,name,note,meta\r\n7,"a, ""b""",,"{""ok"":true}"',
    );
    expect(formatRowCopy(columns, row, 'markdown')).toBe(
      '| id | name | note | meta |\n| --- | --- | --- | --- |\n| 7 | a, "b" | NULL | {"ok":true} |',
    );
    expect(JSON.parse(formatRowCopy(columns, row, 'json'))).toEqual(row);
  });

  test('markdown row copy escapes pipes and line breaks', () => {
    expect(formatRowCopy(['a|b'], { 'a|b': 'x|y\nz' }, 'markdown')).toBe(
      '| a\\|b |\n| --- |\n| x\\|y<br>z |',
    );
  });

  test('grid page export: CSV header once, quoting, null empty', () => {
    const rows = [
      { id: 1, name: 'a, "b"', note: null },
      { id: 2, name: 'plain', note: 'x\ny' },
    ];
    expect(formatRowsExport(['id', 'name', 'note'], rows, 'csv')).toBe(
      'id,name,note\r\n1,"a, ""b""",\r\n2,plain,"x\ny"',
    );
  });

  test('grid page export: JSON projects visible columns, safe file name', () => {
    const parsed = JSON.parse(
      formatRowsExport(['id', 'name'], [{ id: 1, name: 'a', secret: 'hidden' }], 'json'),
    );
    expect(parsed).toEqual([{ id: 1, name: 'a' }]);
    expect(rowsExportFileName('my table/x', 0, 'csv')).toBe('my-table-x-page-1.csv');
    expect(rowsExportFileName('users', 2, 'json')).toBe('users-page-3.json');
  });

  test('grid keys move one cell, clamp at edges, jump Home/End and pages', () => {
    expect(gridCellTarget({ row: 1, column: 1 }, 5, 4, 'ArrowDown')).toEqual({
      row: 2,
      column: 1,
    });
    expect(gridCellTarget({ row: 4, column: 3 }, 5, 4, 'ArrowRight')).toEqual({
      row: 4,
      column: 3,
    });
    expect(gridCellTarget({ row: 2, column: 2 }, 5, 4, 'Home')).toEqual({ row: 2, column: 0 });
    expect(gridCellTarget({ row: 2, column: 2 }, 5, 4, 'End', { ctrlKey: true })).toEqual({
      row: 4,
      column: 3,
    });
    expect(gridCellTarget({ row: 0, column: 1 }, 50, 4, 'PageDown')).toEqual({
      row: 10,
      column: 1,
    });
    expect(gridCellTarget({ row: 3, column: 1 }, 50, 4, 'PageUp')).toEqual({
      row: 0,
      column: 1,
    });
  });

  test('whole-table export progress is determinate and completes at the total', () => {
    expect(exportProgress(0, 1200)).toEqual({ percent: 0, nextOffset: 0 });
    expect(exportProgress(500, 1200)).toEqual({ percent: 41, nextOffset: 500 });
    expect(exportProgress(1200, 1200)).toEqual({ percent: 100, nextOffset: null });
    expect(exportProgress(0, 0)).toEqual({ percent: 100, nextOffset: null });
  });

  test('ER edges come from foreign-key labels, external targets kept', () => {
    expect(parseForeignKey('users(id)')).toEqual({ schema: null, table: 'users', column: 'id' });
    expect(parseForeignKey('public.users(id)')).toEqual({
      schema: 'public',
      table: 'users',
      column: 'id',
    });
    expect(
      erEdges([
        {
          name: 'posts',
          columns: [
            { name: 'id', foreignKey: null },
            { name: 'author_id', foreignKey: 'users(id)' },
            { name: 'org_id', foreignKey: 'orgs(id)' },
          ],
        },
        { name: 'users', columns: [{ name: 'id', foreignKey: null }] },
      ]),
    ).toEqual([
      { fromTable: 'posts', fromColumn: 'author_id', toTable: 'users', toColumn: 'id' },
      { fromTable: 'posts', fromColumn: 'org_id', toTable: 'orgs', toColumn: 'id' },
    ]);
  });
  test('suggested prompts match attached context kinds', () => {
    expect(suggestedPrompts(['diff'])).toEqual(['reviewDiff', 'summariseDiff', 'findBugs']);
    expect(suggestedPrompts(['terminal'])).toEqual(['explainError', 'fixCommand']);
    expect(suggestedPrompts(['db-schema'])).toEqual(['explainQuery', 'optimiseQuery']);
    expect(suggestedPrompts(['image'])).toEqual(['describeImage', 'extractText']);
  });

  test('suggested prompts dedupe across chips and cap the list', () => {
    expect(suggestedPrompts(['selection', 'file', 'diff'])).toEqual([
      'explainContext',
      'findBugs',
      'writeTests',
      'reviewDiff',
    ]);
    expect(suggestedPrompts(['page', 'issue', 'text'], 3)).toHaveLength(3);
  });

  test('conversation export renders a Markdown transcript with attachments', () => {
    const markdown = conversationMarkdown('Příliš žluťoučký', [
      { role: 'user', parts: [{ type: 'text', text: 'Hello' }] },
      {
        role: 'assistant',
        createdAt: '2026-12-28T21:00:00Z',
        parts: [
          { type: 'text', text: 'Hi there' },
          { type: 'file', filename: 'notes.pdf' },
        ],
      },
    ]);
    expect(markdown).toContain('# Příliš žluťoučký');
    expect(markdown).toContain('## You\n\nHello');
    expect(markdown).toContain('## Assistant · 2026-12-28T21:00:00Z\n\nHi there');
    expect(markdown).toContain('[Attachment: notes.pdf]');
    expect(conversationExportFilename('Příliš žluťoučký!')).toBe('prilis-zlutoucky.md');
    expect(conversationExportFilename('***')).toBe('conversation.md');
  });

  test('suggested prompts fall back to generic starters with no context', () => {
    expect(suggestedPrompts([])).toEqual(['planTask', 'explainTopic', 'draftText', 'brainstorm']);
  });
});

describe('saved thread filters (TODO row 59)', () => {
  const entry = (name: string, kind: 'issue' | 'pull', label: string): SavedThreadFilter => ({
    name,
    kind,
    value: {
      query: '',
      label,
      author: '',
      assignee: '',
      mentioned: '',
      milestone: '',
      reviewer: '',
      draft: '',
    },
  });

  test('parse returns only the requested kind with fields intact', () => {
    const raw = JSON.stringify([entry('Bugs', 'issue', 'bug'), entry('Mine', 'pull', 'x')]);
    const parsed = parseSavedThreadFilters(raw, 'issue');
    expect(parsed.map((filter) => filter.name)).toEqual(['Bugs']);
    expect(parsed[0]?.value.label).toBe('bug');
    expect(parseSavedThreadFilters('not json', 'issue')).toEqual([]);
  });

  test('upsert replaces same name case-insensitively, newest first', () => {
    const next = upsertSavedThreadFilter(
      [entry('Bugs', 'issue', 'bug'), entry('Old', 'issue', 'old')],
      entry('bugs', 'issue', 'regression'),
    );
    expect(next.map((filter) => filter.name)).toEqual(['bugs', 'Old']);
    expect(next[0]?.value.label).toBe('regression');
  });

  test('remove deletes only the named filter of that kind', () => {
    const next = removeSavedThreadFilter(
      [entry('Bugs', 'issue', 'bug'), entry('Bugs', 'pull', 'bug')],
      'issue',
      'bugs',
    );
    expect(next.map((filter) => filter.kind)).toEqual(['pull']);
  });
});

describe('branchTitle (TODO row 63 message branch)', () => {
  test('appends the localised suffix to the source title', () => {
    expect(branchTitle('Fix the parser', '(branch)')).toBe('Fix the parser (branch)');
    expect(branchTitle('Opravit parser', '(větev)')).toBe('Opravit parser (větev)');
  });

  test('an untitled source branches to the suffix alone', () => {
    expect(branchTitle('', '(branch)')).toBe('(branch)');
    expect(branchTitle('   ', '(vetva)')).toBe('(vetva)');
  });

  test('a long title trims to fit the 200-character cap, suffix intact', () => {
    const title = branchTitle('x'.repeat(250), '(branch)');
    expect(title).toHaveLength(200);
    expect(title.endsWith(' (branch)')).toBe(true);
  });

  test('dictation appends to the draft with one separating space', () => {
    expect(appendDictation('', '  hello there ')).toBe('hello there');
    expect(appendDictation('fix the bug', 'in the parser')).toBe('fix the bug in the parser');
    expect(appendDictation('fix the bug ', 'in the parser')).toBe('fix the bug in the parser');
    expect(appendDictation('fix the bug\n', 'in the parser')).toBe('fix the bug\nin the parser');
    expect(appendDictation('fix the bug', '   ')).toBe('fix the bug');
  });

  test('dictation locale maps shipped languages to their home region', () => {
    expect(dictationLocale('cs')).toBe('cs-CZ');
    expect(dictationLocale('sk')).toBe('sk-SK');
    expect(dictationLocale('en')).toBe('en-GB');
    expect(dictationLocale('en-US')).toBe('en-US');
  });
  test('permission options state their scope and remembered choices', () => {
    expect(permissionOptionScope('allow_once')).toEqual({
      scope: 'allow-once',
      remembered: false,
      labelKey: 'permissionScopeAllowOnce',
    });
    expect(permissionOptionScope('allow_always').remembered).toBe(true);
    expect(permissionOptionScope('reject_always').scope).toBe('reject-always');
    expect(permissionOptionScope('reject-once').scope).toBe('reject-once');
  });

  test('permission scope falls back to the option label, then unknown', () => {
    expect(permissionOptionScope(undefined, 'Always allow').scope).toBe('allow-always');
    expect(permissionOptionScope(undefined, 'Deny this time').scope).toBe('reject-once');
    expect(permissionOptionScope('custom', 'Proceed')).toEqual({
      scope: 'unknown',
      remembered: false,
      labelKey: 'permissionScopeUnknown',
    });
  });

  test('archived conversations collect under Archived, active groups stay clean', () => {
    const grouped = groupConversations([
      { id: 1, kind: 'chat', archivedAt: null },
      { id: 2, kind: 'acp', archivedAt: '2026-12-28T21:00:00.000Z' },
      { id: 3, kind: 'acp' },
      { id: 4, kind: 'chat', archivedAt: '2026-12-28T20:00:00.000Z' },
      { id: 5, kind: 'assistant', archivedAt: null },
    ]);
    expect(grouped.chats.map((entry) => entry.id)).toEqual([1]);
    expect(grouped.agents.map((entry) => entry.id)).toEqual([3]);
    expect(grouped.archived.map((entry) => entry.id)).toEqual([2, 4]);
  });

  test('unarchiving returns a conversation to its active group', () => {
    const archived = groupConversations([
      { id: 7, kind: 'chat', archivedAt: '2026-12-28T21:00:00.000Z' },
    ]);
    expect(archived.archived).toHaveLength(1);
    const restored = groupConversations([{ id: 7, kind: 'chat', archivedAt: null }]);
    expect(restored.chats.map((entry) => entry.id)).toEqual([7]);
    expect(restored.archived).toEqual([]);
  });
});

describe('database grid / ER / diff / scheduled export (TODO rows 36+38)', () => {
  test('grid keys move, clamp, page, and Tab walks reading order', () => {
    expect(nextGridCell({ row: 0, column: 0 }, 'ArrowDown', 3, 2)).toEqual({ row: 1, column: 0 });
    expect(nextGridCell({ row: 0, column: 0 }, 'ArrowUp', 3, 2)).toEqual({ row: 0, column: 0 });
    expect(nextGridCell({ row: 1, column: 1 }, 'Tab', 3, 2)).toEqual({ row: 2, column: 0 });
    expect(nextGridCell({ row: 2, column: 1 }, 'Tab', 3, 2)).toBeNull();
    expect(nextGridCell({ row: 0, column: 0 }, 'Tab', 3, 2, { shift: true })).toBeNull();
    expect(nextGridCell({ row: 0, column: 1 }, 'End', 30, 2, { ctrlOrMeta: true })).toEqual({
      row: 29,
      column: 1,
    });
    expect(nextGridCell({ row: 0, column: 0 }, 'PageDown', 30, 2)).toEqual({ row: 10, column: 0 });
    expect(nextGridCell({ row: 0, column: 0 }, 'x', 3, 2)).toBeNull();
    expect(nextGridCell({ row: 0, column: 0 }, 'ArrowDown', 0, 2)).toBeNull();
  });

  test('foreign keys parse schema-qualified and bare, junk refused', () => {
    expect(parseForeignKey('public.users(id)')).toEqual({
      schema: 'public',
      table: 'users',
      column: 'id',
    });
    expect(parseForeignKey('users(id)')).toEqual({ schema: null, table: 'users', column: 'id' });
    expect(parseForeignKey('users')).toBeNull();
    expect(parseForeignKey(null)).toBeNull();
  });

  test('ER diagram layers referenced tables left, external refs separated', () => {
    const diagram = buildErDiagram([
      {
        name: 'orders',
        columns: [
          { name: 'id', type: 'int', primaryKey: true, foreignKey: null },
          { name: 'user_id', type: 'int', primaryKey: false, foreignKey: 'public.users(id)' },
          { name: 'coupon_id', type: 'int', primaryKey: false, foreignKey: 'coupons(id)' },
        ],
      },
      {
        name: 'users',
        columns: [{ name: 'id', type: 'int', primaryKey: true, foreignKey: null }],
      },
    ]);
    const users = diagram.nodes.find((node) => node.name === 'users');
    const orders = diagram.nodes.find((node) => node.name === 'orders');
    expect(users && orders && users.x < orders.x).toBe(true);
    expect(diagram.edges).toEqual([
      { fromTable: 'orders', fromColumn: 'user_id', toTable: 'users', toColumn: 'id' },
    ]);
    expect(diagram.externalReferences).toHaveLength(1);
    expect(diagram.width).toBeGreaterThan(220);
  });

  test('row diff matches by key and names changed columns only', () => {
    const diff = diffRows(
      [
        { id: 1, name: 'a', meta: { x: 1, y: 2 } },
        { id: 2, name: 'gone', meta: null },
        { id: 3, name: 'same', meta: null },
      ],
      [
        { id: 1, name: 'b', meta: { y: 2, x: 1 } },
        { id: 3, name: 'same', meta: null },
        { id: 4, name: 'new', meta: null },
      ],
      ['id'],
      ['id', 'name', 'meta'],
    );
    expect(diff.added.map((row) => row.id)).toEqual([4]);
    expect(diff.removed.map((row) => row.id)).toEqual([2]);
    expect(diff.unchangedCount).toBe(1);
    expect(diff.changed).toEqual([
      { key: { id: 1 }, changes: [{ column: 'name', before: 'a', after: 'b' }] },
    ]);
    // 1 and "1" are different values, not a phantom match.
    expect(diffRows([{ id: 1 }], [{ id: '1' }], ['id'], ['id']).unchangedCount).toBe(0);
  });

  test('export schedules parse defensively, upsert, remove, and come due', () => {
    const base = {
      connectionId: null,
      schema: 'public',
      table: 'users',
      format: 'csv' as const,
      intervalHours: 24,
      createdAt: 1_000,
      lastRunAt: null,
    };
    expect(parseExportSchedules(JSON.stringify([base, { junk: true }, base]))).toEqual([base]);
    expect(parseExportSchedules('not json')).toEqual([]);
    expect(parseExportSchedules(JSON.stringify([{ ...base, intervalHours: 3 }]))).toEqual([]);
    const updated = upsertExportSchedule([base], { ...base, intervalHours: 1 });
    expect(updated).toHaveLength(1);
    expect(updated[0]?.intervalHours).toBe(1);
    expect(removeExportSchedule(updated, base)).toEqual([]);
    expect(exportScheduleNextRun(base)).toBe(1_000 + 24 * 3_600_000);
    expect(exportScheduleDue(base, 1_000 + 24 * 3_600_000)).toBe(true);
    expect(exportScheduleDue({ ...base, lastRunAt: 5_000 }, 1_000 + 24 * 3_600_000)).toBe(false);
    expect(wholeTableExportFileName('my table!', 'json')).toBe('my-table-all.json');
  });
});
