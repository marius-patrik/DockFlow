import { describe, expect, test } from 'bun:test';
import { nativeUpdateErrorText } from '../../../plugins/remote/functions/native-update/native-update-error-text';

describe('native update error text (#1770/#1905)', () => {
  test('Tauri invoke string rejection is surfaced verbatim', () => {
    expect(nativeUpdateErrorText('error sending request: 404 Not Found')).toBe(
      'error sending request: 404 Not Found',
    );
  });

  test('Error and message-object failures surface their message', () => {
    expect(nativeUpdateErrorText(new Error('signature mismatch'))).toBe('signature mismatch');
    expect(nativeUpdateErrorText({ message: 'manifest parse failed' })).toBe(
      'manifest parse failed',
    );
  });

  test('unknown shapes still produce text, never empty silence', () => {
    expect(nativeUpdateErrorText(undefined)).toBe('undefined');
    expect(nativeUpdateErrorText(new Error(''))).toBe('Error');
  });
});
