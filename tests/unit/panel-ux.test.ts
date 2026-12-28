import { describe, expect, test } from 'bun:test';
import { classifyGitHubState } from '../../src/lib/panel-ux/classify-github-state';
import { countdownSeconds } from '../../src/lib/panel-ux/countdown-seconds';
import { diagramSnapGuides } from '../../src/lib/panel-ux/diagram-snap-guides';
import { filterTabsByQuery } from '../../src/lib/panel-ux/filter-tabs-by-query';
import { groupConversations } from '../../src/lib/panel-ux/group-conversations';
import { nextDiagramSelection } from '../../src/lib/panel-ux/next-diagram-selection';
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

  test('suggested prompts fall back to generic starters with no context', () => {
    expect(suggestedPrompts([])).toEqual(['planTask', 'explainTopic', 'draftText', 'brainstorm']);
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
