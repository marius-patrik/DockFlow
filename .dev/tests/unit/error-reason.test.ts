import { describe, expect, test } from 'bun:test';
import { errorCopy } from '../../../packages/client/src/lib/microcopy/error-copy';
import { errorReason } from '../../../packages/client/src/lib/microcopy/error-reason';

describe('errorReason', () => {
  test('reads the message from errors, strings and message records', () => {
    expect(errorReason(new Error('Disk full'))).toBe('Disk full');
    expect(errorReason('  Network unreachable  ')).toBe('Network unreachable');
    expect(errorReason({ message: 'ffmpeg exited with code 1' })).toBe('ffmpeg exited with code 1');
  });

  test('composes with translated fragments into the full template', () => {
    const composed = errorCopy({
      what: 'The analysis did not start',
      why: errorReason(new Error('No server tracks are readable')),
      action: 'Check the library connection, then try again',
      preserved: 'Your library is unchanged',
    });
    expect(composed.title).toBe('The analysis did not start');
    expect(composed.description).toBe(
      'No server tracks are readable. Check the library connection, then try again. Your library is unchanged.',
    );
  });

  test('caps a long server dump so the toast stays readable', () => {
    const reason = errorReason(new Error('x'.repeat(500)));
    expect(reason).toBeDefined();
    expect(reason?.length).toBeLessThanOrEqual(240);
    expect(reason?.endsWith('…')).toBe(true);
  });
});
