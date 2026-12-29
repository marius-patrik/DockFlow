import { describe, expect, test } from 'bun:test';
import { successCopy } from '../../../packages/client/src/lib/microcopy/success-copy';

describe('successCopy', () => {
  test('composes done, detail and next in order', () => {
    expect(
      successCopy({
        done: 'Copied password',
        detail: 'Clipboard clears in 30 s',
        next: 'Paste it where you need it',
      }),
    ).toEqual({
      title: 'Copied password',
      description: 'Clipboard clears in 30 s. Paste it where you need it.',
    });
  });

  test('normalises fragments to one sentence each and skips empty parts', () => {
    expect(
      successCopy({ done: 'Layout saved.', detail: '  Synced to your account... ', next: '' }),
    ).toEqual({ title: 'Layout saved', description: 'Synced to your account.' });
  });

  test('done-only success still reads as a complete title', () => {
    expect(successCopy({ done: 'Committed changes' })).toEqual({
      title: 'Committed changes',
      description: '',
    });
  });
});
