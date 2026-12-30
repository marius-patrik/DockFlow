import { describe, expect, test } from 'bun:test';
import {
  normalizeWizardState,
  setWizardKind,
  wizardAdvance,
  wizardBack,
  wizardBlockers,
  wizardFinishReady,
  wizardGoTo,
  wizardProgress,
} from '../../../packages/client/src/lib/document/mailings-wizard';

const ready = { recipientCount: 3, includedCount: 2, mergeFieldCount: 4 };

describe('document mailings wizard', () => {
  test('normalizes junk state fail-closed', () => {
    expect(normalizeWizardState(null)).toEqual({
      kind: 'letters',
      step: 'document-type',
      furthestStep: 'document-type',
    });
    expect(
      normalizeWizardState({ kind: 'bogus', step: 'preview', furthestStep: 'recipients' }),
    ).toEqual({
      kind: 'letters',
      step: 'preview',
      furthestStep: 'preview',
    });
    expect(setWizardKind(normalizeWizardState(null), 'labels').kind).toBe('labels');
    expect(setWizardKind(normalizeWizardState(null), 'bogus').kind).toBe('letters');
  });

  test('walks all six steps when gates are met', () => {
    let state = normalizeWizardState(null);
    for (const step of [
      'starting-document',
      'recipients',
      'write-letter',
      'preview',
      'finish',
    ] as const) {
      const move = wizardAdvance(state, ready);
      expect(move.moved).toBe(true);
      expect(move.blockers).toEqual([]);
      state = move.state;
      expect(state.step).toBe(step);
      expect(state.furthestStep).toBe(step);
    }
    expect(wizardAdvance(state, ready)).toEqual({
      state,
      moved: false,
      blockers: ['already-at-finish'],
    });
    expect(wizardFinishReady(state, ready)).toEqual({ ready: true, blockers: [] });
  });

  test('recipients step blocks empty and all-excluded lists', () => {
    const state = normalizeWizardState({ step: 'recipients' });
    expect(wizardBlockers(state, {})).toEqual(['no-recipients']);
    expect(wizardBlockers(state, { recipientCount: 2, includedCount: 0 })).toEqual([
      'no-included-recipients',
    ]);
    expect(wizardAdvance(state, { recipientCount: 'x', includedCount: 2 }).moved).toBe(false);
    expect(wizardAdvance(state, ready).state.step).toBe('write-letter');
  });

  test('starting document and merge fields gate their steps', () => {
    expect(
      wizardBlockers(normalizeWizardState({ step: 'starting-document' }), {
        hasStartingDocument: false,
      }),
    ).toEqual(['no-starting-document']);
    expect(wizardBlockers(normalizeWizardState({ step: 'starting-document' }), {})).toEqual([]);
    expect(wizardBlockers(normalizeWizardState({ step: 'write-letter' }), ready)).toEqual([]);
    expect(
      wizardBlockers(normalizeWizardState({ step: 'write-letter' }), { mergeFieldCount: 0 }),
    ).toEqual(['no-merge-fields']);
  });

  test('preview rechecks included recipients before finish', () => {
    const state = normalizeWizardState({ step: 'preview', furthestStep: 'preview' });
    expect(wizardAdvance(state, { ...ready, includedCount: 0 }).blockers).toEqual([
      'no-included-recipients',
    ]);
    expect(wizardAdvance(state, ready).state.step).toBe('finish');
  });

  test('normal document skips recipient and field gates', () => {
    const state = normalizeWizardState({ kind: 'normal', step: 'recipients' });
    expect(wizardBlockers(state, {})).toEqual([]);
    const finish = normalizeWizardState({ kind: 'normal', step: 'finish' });
    expect(wizardFinishReady(finish, {})).toEqual({ ready: true, blockers: [] });
  });

  test('back and revisiting visited steps are free, furthest is kept', () => {
    const state = normalizeWizardState({ step: 'preview', furthestStep: 'preview' });
    expect(wizardBack(state).step).toBe('write-letter');
    expect(wizardBack(state).furthestStep).toBe('preview');
    expect(wizardBack(normalizeWizardState(null)).step).toBe('document-type');
    const jump = wizardGoTo(state, 'recipients', {});
    expect(jump.moved).toBe(true);
    expect(jump.state.step).toBe('recipients');
    expect(wizardGoTo(jump.state, 'preview', {}).state.step).toBe('preview');
  });

  test('forward jump stops at the first blocked step', () => {
    const blocked = wizardGoTo(normalizeWizardState(null), 'finish', {});
    expect(blocked.state.step).toBe('recipients');
    expect(blocked.blockers).toEqual(['no-recipients']);
    const ok = wizardGoTo(normalizeWizardState(null), 'finish', ready);
    expect(ok.state.step).toBe('finish');
    expect(ok.moved).toBe(true);
    expect(wizardGoTo(normalizeWizardState(null), 'bogus', ready).state.step).toBe('document-type');
  });

  test('progress and finish readiness report honestly', () => {
    const state = normalizeWizardState({ step: 'write-letter', furthestStep: 'preview' });
    expect(wizardProgress(state)).toEqual({
      current: 4,
      total: 6,
      percent: 67,
      completedSteps: ['document-type', 'starting-document', 'recipients', 'write-letter'],
    });
    expect(wizardFinishReady(state, ready)).toEqual({
      ready: false,
      blockers: ['not-at-finish'],
    });
    expect(
      wizardFinishReady(normalizeWizardState({ step: 'finish' }), {
        includedCount: 0,
        mergeFieldCount: 0,
      }).blockers,
    ).toEqual(['no-included-recipients', 'no-merge-fields']);
  });
});
