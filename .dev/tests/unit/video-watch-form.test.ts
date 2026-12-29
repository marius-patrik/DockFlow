import { describe, expect, test } from 'bun:test';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';
import { validateWatchJoinCode } from '../../../packages/client/src/lib/validate-watch-join-code';

describe('video watch form adoption', () => {
  test('joining a room submits with a room code', () => {
    expect(
      validateWatchJoinCode('ABCD1234', {
        label: 'Room code',
        required: 'required-msg',
        tooShort: 'too-short-msg',
      }),
    ).toEqual([]);
  });

  test('sending chat submits with a message', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'video-watch-chat', label: 'Message', value: 'hello room' }],
        'required-msg',
      ),
    ).toEqual([]);
  });
});
