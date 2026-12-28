import { describe, expect, test } from 'bun:test';
import { branchTitle } from '../../src/lib/panel-ux/branch-title';
import { classifyGitHubState } from '../../src/lib/panel-ux/classify-github-state';
import { countdownSeconds } from '../../src/lib/panel-ux/countdown-seconds';
import { diagramSnapGuides } from '../../src/lib/panel-ux/diagram-snap-guides';
import { filterTabsByQuery } from '../../src/lib/panel-ux/filter-tabs-by-query';
import { githubQuotaNotice } from '../../src/lib/panel-ux/github-quota-notice';
import { nextDiagramSelection } from '../../src/lib/panel-ux/next-diagram-selection';
import { suggestedPrompts } from '../../src/lib/panel-ux/suggested-prompts';
import { githubCreatePrefill } from '../../src/lib/panel-ux/github-create-prefill';
import { nextTriageIndex } from '../../src/lib/panel-ux/next-triage-index';
import {
  parseSavedThreadFilters,
  type SavedThreadFilter,
} from '../../src/lib/panel-ux/parse-saved-thread-filters';
import { removeSavedThreadFilter } from '../../src/lib/panel-ux/remove-saved-thread-filter';
import { tabHoverPreview } from '../../src/lib/panel-ux/tab-hover-preview';
import { terminalFindMatches } from '../../src/lib/panel-ux/terminal-find-matches';
import { terminalLinkRanges } from '../../src/lib/panel-ux/terminal-link-ranges';
import { upsertSavedThreadFilter } from '../../src/lib/panel-ux/upsert-saved-thread-filter';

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
