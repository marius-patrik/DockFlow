import { describe, expect, test } from 'bun:test';
import { gistDraftErrors } from '@dockflow/lib/github-gist-draft-errors';
import { suggestFileName } from '../../../packages/client/src/lib/smart-defaults/suggest-file-name';
import { gistDraftErrors } from '../../../plugins/forge/functions/github-gist-draft-errors';

const copy = {
  filenameLabel: 'Filename',
  contentLabel: 'File content',
  required: 'Enter a value.',
  duplicate: 'Each file needs a different filename.',
};

describe('gist draft validation', () => {
  test('a complete draft submits with no errors', () => {
    expect(
      gistDraftErrors([{ key: 'a', filename: 'notes.md', content: 'hello', removed: false }], copy),
    ).toEqual([]);
  });

  test('blank filename and content land on their fields in order', () => {
    const errors = gistDraftErrors(
      [{ key: 'a', filename: ' ', content: '', removed: false }],
      copy,
    );
    expect(errors.map((error) => error.fieldId)).toEqual(['gist-filename-a', 'gist-content-a']);
  });

  test('duplicate filenames are explained on the later file; removed files skip', () => {
    const errors = gistDraftErrors(
      [
        { key: 'a', filename: 'x.ts', content: '1', removed: false },
        { key: 'b', filename: 'X.ts', content: '2', removed: false },
        { key: 'c', filename: '', content: '', removed: true },
      ],
      copy,
    );
    expect(errors).toEqual([
      { fieldId: 'gist-filename-b', label: 'Filename', message: copy.duplicate },
    ]);
  });

  test('the smart filename default follows sibling extensions and uniquifies', () => {
    expect(
      suggestFileName({
        siblings: [
          { name: 'a.ts', type: 'file' },
          { name: 'b.ts', type: 'file' },
          { name: 'untitled.ts', type: 'file' },
        ],
      }),
    ).toBe('untitled-2.ts');
  });
});
