import { describe, expect, test } from 'bun:test';
import { validateFileEntryName } from '../../../packages/client/src/lib/file-tree/validate-file-entry-name';
import { isControlCharacter } from '../../../packages/client/src/lib/is-control-character';
import { safeDownloadFilename } from '../../../packages/server/src/browser/safe-download-filename';

describe('isControlCharacter', () => {
  test('flags C0 controls and DEL, passes printable and C1 characters', () => {
    expect(isControlCharacter('\u0000')).toBe(true);
    expect(isControlCharacter('\u001f')).toBe(true);
    expect(isControlCharacter('\u007f')).toBe(true);
    expect(isControlCharacter(' ')).toBe(false);
    expect(isControlCharacter('a')).toBe(false);
    expect(isControlCharacter('\u0085')).toBe(false);
    expect(isControlCharacter('é')).toBe(false);
  });

  test('name validation and download filenames reject/replace controls', () => {
    expect(validateFileEntryName('a\u0007b')).toBe('Name cannot contain control characters.');
    expect(validateFileEntryName('report.txt')).toBeNull();
    expect(safeDownloadFilename('../a<b>\u0007c.txt')).toBe('a_b__c.txt');
    expect(safeDownloadFilename('...')).toBe('download');
  });
});
