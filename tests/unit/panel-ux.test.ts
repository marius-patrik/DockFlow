import { describe, expect, test } from 'bun:test';
import { appendDictation } from '../../src/lib/panel-ux/append-dictation';
import { classifyGitHubState } from '../../src/lib/panel-ux/classify-github-state';
import {
  conversationExportFilename,
  conversationMarkdown,
} from '../../src/lib/panel-ux/conversation-markdown';
import { classifySqlRisk } from '../../src/lib/panel-ux/classify-sql-risk';
import { countdownSeconds } from '../../src/lib/panel-ux/countdown-seconds';
import { diagramSnapGuides } from '../../src/lib/panel-ux/diagram-snap-guides';
import { filterSchemaEntries } from '../../src/lib/panel-ux/filter-schema-entries';
import { dictationLocale } from '../../src/lib/panel-ux/dictation-locale';
import { filterTabsByQuery } from '../../src/lib/panel-ux/filter-tabs-by-query';
import { groupConversations } from '../../src/lib/panel-ux/group-conversations';
import { nextDiagramSelection } from '../../src/lib/panel-ux/next-diagram-selection';
import { permissionOptionScope } from '../../src/lib/panel-ux/permission-option-scope';
import { suggestedPrompts } from '../../src/lib/panel-ux/suggested-prompts';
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
