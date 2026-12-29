import { describe, expect, test } from 'bun:test';
import { errorCopy } from '../../../packages/client/src/lib/microcopy/error-copy';

describe('errorCopy', () => {
  test('composes what, why, action and preserved in order', () => {
    expect(
      errorCopy({
        what: 'Those preferences were not imported',
        why: 'That file is not a video preferences JSON',
        action: 'Export preferences from Dockflow and import that file',
        preserved: 'Your current preferences are unchanged',
      }),
    ).toEqual({
      title: 'Those preferences were not imported',
      description:
        'That file is not a video preferences JSON. Export preferences from Dockflow and import that file. Your current preferences are unchanged.',
    });
  });

  test('normalises fragments to one sentence each and skips empty parts', () => {
    expect(
      errorCopy({ what: 'Save failed.', why: '  Disk full... ', action: '', preserved: undefined }),
    ).toEqual({ title: 'Save failed', description: 'Disk full.' });
  });

  test('what-only error still reads as a complete title', () => {
    expect(errorCopy({ what: 'The video job did not start' })).toEqual({
      title: 'The video job did not start',
      description: '',
    });
  });
});
