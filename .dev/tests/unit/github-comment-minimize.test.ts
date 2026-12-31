import { describe, expect, test } from 'bun:test';
import {
  COMMENT_MINIMIZE_CLASSIFIERS,
  NOT_MINIMIZED,
} from '@dockflow/plugin-forge/functions/github-comment-minimize';
import { normalizeMinimizedReason } from '../../../packages/client/src/lib/normalize-minimized-reason';
import {
  mapMinimizedState,
  minimizedReasonKey,
} from '../../../packages/lib/src/github-comment-minimize';

describe('github comment minimize', () => {
  test('classifiers are GitHub ReportedContentClassifiers in menu order', () => {
    expect([...COMMENT_MINIMIZE_CLASSIFIERS]).toEqual([
      'SPAM',
      'ABUSE',
      'OFF_TOPIC',
      'OUTDATED',
      'DUPLICATE',
      'RESOLVED',
    ]);
  });

  test('reason normalisation folds case, spaces and hyphens; junk is null', () => {
    expect(normalizeMinimizedReason('SPAM')).toBe('SPAM');
    expect(normalizeMinimizedReason('off-topic')).toBe('OFF_TOPIC');
    expect(normalizeMinimizedReason(' Off Topic ')).toBe('OFF_TOPIC');
    expect(normalizeMinimizedReason('resolved')).toBe('RESOLVED');
    expect(normalizeMinimizedReason('rude')).toBeNull();
    expect(normalizeMinimizedReason('')).toBeNull();
    expect(normalizeMinimizedReason(null)).toBeNull();
    expect(normalizeMinimizedReason(42)).toBeNull();
  });

  test('state mapping is junk-tolerant and reason only when minimized', () => {
    expect(
      mapMinimizedState({
        isMinimized: true,
        minimizedReason: 'duplicate',
        viewerCanMinimize: true,
      }),
    ).toEqual({ isMinimized: true, minimizedReason: 'DUPLICATE', viewerCanMinimize: true });
    // A stale reason on a visible comment never leaks through.
    expect(mapMinimizedState({ isMinimized: false, minimizedReason: 'SPAM' })).toEqual({
      isMinimized: false,
      minimizedReason: null,
      viewerCanMinimize: false,
    });
    expect(mapMinimizedState(null)).toEqual(NOT_MINIMIZED);
    expect(mapMinimizedState('junk')).toEqual(NOT_MINIMIZED);
    expect(mapMinimizedState({ isMinimized: 'yes', viewerCanMinimize: 1 })).toEqual(NOT_MINIMIZED);
    expect(mapMinimizedState({ isMinimized: true, minimizedReason: '???' })).toEqual({
      isMinimized: true,
      minimizedReason: null,
      viewerCanMinimize: false,
    });
  });

  test('i18n key suffixes are camelCase', () => {
    expect(minimizedReasonKey('SPAM')).toBe('spam');
    expect(minimizedReasonKey('OFF_TOPIC')).toBe('offTopic');
    expect(minimizedReasonKey('RESOLVED')).toBe('resolved');
  });
});
