import { describe, expect, test } from 'bun:test';
import { branchTitle } from '../../src/lib/panel-ux/branch-title';
import { classifyGitHubState } from '../../src/lib/panel-ux/classify-github-state';
import { countdownSeconds } from '../../src/lib/panel-ux/countdown-seconds';
import { diagramSnapGuides } from '../../src/lib/panel-ux/diagram-snap-guides';
import { filterTabsByQuery } from '../../src/lib/panel-ux/filter-tabs-by-query';
import { githubQuotaNotice } from '../../src/lib/panel-ux/github-quota-notice';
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
});
