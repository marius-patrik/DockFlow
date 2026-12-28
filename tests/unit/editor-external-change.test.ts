import { describe, expect, test } from 'bun:test';
import { externalChangeState } from '../../src/lib/editor-external-change/external-change-state';

describe('externalChangeState', () => {
  test('unchanged disk stays in sync whatever the draft', () => {
    expect(externalChangeState('a', 'a', null)).toBe('in-sync');
    expect(externalChangeState('a', 'a', 'mine')).toBe('in-sync');
  });

  test('clean buffer reloads the external change', () => {
    expect(externalChangeState('a', 'b', null)).toBe('reload');
    expect(externalChangeState('a', 'b', 'a')).toBe('reload');
  });

  test('dirty buffer facing different disk content conflicts', () => {
    expect(externalChangeState('a', 'b', 'mine')).toBe('conflict');
  });

  test('draft already equal to disk reloads (own save echo)', () => {
    expect(externalChangeState('a', 'b', 'b')).toBe('reload');
  });
});
