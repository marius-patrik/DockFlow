import { describe, expect, test } from 'bun:test';
import { externalChangeState } from '../../../packages/client/src/lib/editor/external-change-state';

describe('externalChangeState (TODO row 57)', () => {
  test('untouched buffer on unchanged disk is clean', () => {
    expect(externalChangeState({ baseline: 'a', disk: 'a', draft: null })).toBe('clean');
  });

  test('only the buffer moved is dirty and safe to save', () => {
    expect(externalChangeState({ baseline: 'a', disk: 'a', draft: 'b' })).toBe('dirty');
  });

  test('only disk moved is external and adoptable', () => {
    expect(externalChangeState({ baseline: 'a', disk: 'b', draft: null })).toBe('external');
    expect(externalChangeState({ baseline: 'a', disk: 'b', draft: 'a' })).toBe('external');
  });

  test('both moved to the same content converged', () => {
    expect(externalChangeState({ baseline: 'a', disk: 'b', draft: 'b' })).toBe('converged');
  });

  test('both moved apart is a conflict that blocks saving', () => {
    expect(externalChangeState({ baseline: 'a', disk: 'b', draft: 'c' })).toBe('conflict');
  });
});
