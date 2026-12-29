import { describe, expect, test } from 'bun:test';
import { removeOptimisticMessage } from '../../../packages/client/src/lib/perf/remove-optimistic-message';

describe('removeOptimisticMessage (optimistic send rollback, UX §10)', () => {
  test('a refused send removes exactly its echo and keeps later messages', () => {
    const messages = [
      { id: 1, role: 'user' },
      { id: 'local-2', role: 'user' },
      { id: 'local-3', role: 'assistant' },
    ];
    expect(removeOptimisticMessage(messages, 'local-2')).toEqual([
      { id: 1, role: 'user' },
      { id: 'local-3', role: 'assistant' },
    ]);
  });

  test('an unknown id returns the transcript unchanged', () => {
    const messages = [{ id: 1, role: 'user' }];
    expect(removeOptimisticMessage(messages, 'local-missing')).toEqual(messages);
    expect(removeOptimisticMessage([], 'local-1')).toEqual([]);
  });
});
