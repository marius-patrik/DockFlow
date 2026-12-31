import { describe, expect, test } from 'bun:test';
import { buildSuccessToast } from '@dockflow/lib/panel-states/build-success-toast';
import { PANEL_IDS } from '@/lib/layout/panel-ids';
import { buildEmptyStateModel } from '@/lib/panel-states/build-empty-state-model';
import { claimMilestone } from '@/lib/panel-states/claim-milestone';
import { loadingExplanation } from '@/lib/panel-states/loading-explanation';
import { PANEL_STATE_KINDS } from '@/lib/panel-states/panel-state-kinds';
import { panelStateMatrix, STATE_MATRIX_KINDS } from '@/lib/panel-states/panel-state-matrix';
import { CONFETTI_PARTICLE_COUNT, planConfettiBurst } from '@/lib/panel-states/plan-confetti-burst';
import { resolveConflictChoice } from '@/lib/panel-states/resolve-conflict-choice';
import { runBatch } from '@/lib/panel-states/run-batch';
import { shouldFireConfetti } from '@/lib/panel-states/should-fire-confetti';
import { staleDataInfo } from '@/lib/panel-states/stale-data-info';
import { stateSurfaceFor } from '@/lib/panel-states/state-surface-for';
import { summarizeBatch } from '@/lib/panel-states/summarize-batch';

describe('panel state matrix', () => {
  test('every state kind maps to a shared surface with a recovery', () => {
    for (const kind of PANEL_STATE_KINDS) {
      const surface = stateSurfaceFor(kind);
      expect(surface.kind).toBe(kind);
      expect(surface.surface.length).toBeGreaterThan(0);
      expect(surface.recovery.length).toBeGreaterThan(0);
    }
    expect(PANEL_STATE_KINDS).toContain('partial-failure');
    expect(PANEL_STATE_KINDS).toContain('conflict');
  });

  test('the matrix covers every panel in every matrix state with a designed cell', () => {
    const matrix = panelStateMatrix();
    expect(STATE_MATRIX_KINDS).toEqual([
      'empty',
      'loading',
      'error',
      'success',
      'offline',
      'signed-out',
      'no-permission',
      'too-large',
      'corrupt',
    ]);
    expect(matrix.length).toBe(PANEL_IDS.length * STATE_MATRIX_KINDS.length);
    for (const panelId of PANEL_IDS) {
      const cells = matrix.filter((cell) => cell.panelId === panelId);
      expect(cells.map((cell) => cell.kind)).toEqual([...STATE_MATRIX_KINDS]);
      for (const cell of cells) {
        expect(cell.surface).toBe(stateSurfaceFor(cell.kind).surface);
        expect(cell.recovery.length).toBeGreaterThan(0);
      }
    }
    const corrupt = matrix.find((cell) => cell.panelId === 'files' && cell.kind === 'corrupt');
    expect(corrupt?.surface).toBe('PanelErrorBoundary');
    expect(corrupt?.recovery).toContain('shell survives');
  });
});

describe('teaching empty state model', () => {
  test('purpose, primary, secondary and shortcut survive in order', () => {
    const model = buildEmptyStateModel({
      title: ' No table selected ',
      purpose: 'Pick a table, or run SQL.',
      primary: { label: 'Open SQL tab', onAction: () => {} },
      secondary: { label: 'Show tables', onAction: () => {} },
      shortcutHint: '⌘K',
    });
    expect(model.title).toBe('No table selected');
    expect(model.primary.label).toBe('Open SQL tab');
    expect(model.secondary?.label).toBe('Show tables');
    expect(model.shortcutHint).toBe('⌘K');
  });
});

describe('loading explanation', () => {
  test('stage label shows and ten seconds explains itself', () => {
    expect(loadingExplanation(2_000, 'Converting…')).toEqual({
      stage: 'Converting…',
      explainsItself: false,
      elapsedSeconds: 2,
    });
    expect(loadingExplanation(12_500, 'Cloning…').explainsItself).toBe(true);
    expect(loadingExplanation(12_500).stage).toBe('Loading…');
  });
});

describe('stale data info', () => {
  test('fresh data is current, old and offline data report their age', () => {
    const now = 1_000_000_000;
    expect(staleDataInfo(now - 10_000, now, false).stale).toBe(false);
    expect(staleDataInfo(now - 10 * 60_000, now, false)).toMatchObject({
      stale: true,
      labelKind: 'minutesAgo',
      count: 10,
    });
    expect(staleDataInfo(now - 5_000, now, true)).toMatchObject({
      stale: true,
      labelKind: 'offlineSince',
    });
  });
});

describe('partial failure batch', () => {
  test('each item reports and retry targets only the failures', async () => {
    const results = await runBatch(['a.txt', 'b.txt', 'c.txt'], async (item) => {
      if (item === 'b.txt') throw new Error('already exists');
    });
    const summary = summarizeBatch(results);
    expect(summary.succeeded).toEqual(['a.txt', 'c.txt']);
    expect(summary.failed).toEqual([{ item: 'b.txt', error: 'already exists' }]);
    expect(summary.partial).toBe(true);
    expect(summary.allFailed).toBe(false);
  });

  test('a clean batch is a plain success', async () => {
    const summary = summarizeBatch(await runBatch([1, 2], async () => {}));
    expect(summary.succeeded).toEqual([1, 2]);
    expect(summary.partial).toBe(false);
  });
});

describe('conflict choice', () => {
  test('the chosen version becomes current and the other is preserved', () => {
    expect(resolveConflictChoice('mine', 'theirs', 'mine')).toEqual({
      choice: 'mine',
      current: 'mine',
      preserved: 'theirs',
    });
    expect(resolveConflictChoice('mine', 'theirs', 'theirs').current).toBe('theirs');
    expect(resolveConflictChoice('mine', 'theirs', 'keep-both').preserved).toBe('theirs');
  });
});

describe('success toast', () => {
  test('quiet confirmation, with Undo when reversible', () => {
    expect(buildSuccessToast({ title: 'Committed' })).toEqual({
      type: 'success',
      title: 'Committed',
    });
    let undone = false;
    const toast = buildSuccessToast({
      title: 'Deleted profile Focus',
      undoLabel: 'Undo',
      onUndo: () => {
        undone = true;
      },
    });
    toast.actionProps?.onClick();
    expect(toast.actionProps?.children).toBe('Undo');
    expect(undone).toBe(true);
  });
});

describe('milestone once', () => {
  test('first claim fires, later claims stay quiet, junk storage recovers', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    };
    expect(claimMilestone('first-commit', storage)).toBe(true);
    expect(claimMilestone('first-commit', storage)).toBe(false);
    expect(claimMilestone('vault-created', storage)).toBe(true);
    store.set('dockflow:milestones', 'not json');
    expect(claimMilestone('profile-saved', storage)).toBe(true);
  });
});

describe('empty-state illustration scene', () => {
  test('each empty kind draws its own scene, default nothing-yet', async () => {
    const { emptyStateScene } = await import('@/lib/panel-states/empty-state-scene');
    expect(emptyStateScene('nothing-yet')).toBe('inbox');
    expect(emptyStateScene('no-results')).toBe('search');
    expect(emptyStateScene('all-done')).toBe('done');
    expect(emptyStateScene('offline')).toBe('offline');
    expect(emptyStateScene('no-data')).toBe('chart');
    expect(emptyStateScene(undefined)).toBe('inbox');
  });
});

describe('milestone confetti plan', () => {
  test('burst is deterministic per milestone and spreads across the viewport', () => {
    const burst = planConfettiBurst('first-commit');
    expect(burst).toEqual(planConfettiBurst('first-commit'));
    expect(burst.length).toBe(CONFETTI_PARTICLE_COUNT);
    expect(burst).not.toEqual(planConfettiBurst('vault-created'));
    for (const particle of burst) {
      expect(particle.leftPercent).toBeGreaterThanOrEqual(8);
      expect(particle.leftPercent).toBeLessThanOrEqual(92);
      expect(particle.durationMs).toBeGreaterThanOrEqual(1600);
      expect(particle.color.startsWith('var(--')).toBe(true);
    }
    expect(new Set(burst.map((p) => p.color)).size).toBe(7);
  });

  test('confetti fires at full motion and stays still when reduced or off', () => {
    expect(shouldFireConfetti('full')).toBe(true);
    expect(shouldFireConfetti('reduced')).toBe(false);
    expect(shouldFireConfetti('off')).toBe(false);
  });
});
