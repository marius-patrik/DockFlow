import { describe, expect, test } from 'bun:test';
import { cloneCommands } from '../../../packages/client/src/lib/clone-commands';
import { filePermalink } from '../../../packages/client/src/lib/file-permalink';
import { filePreviewKind } from '../../../packages/client/src/lib/file-preview-kind';
import { languageColor } from '../../../packages/client/src/lib/language-color';
import { languageShares } from '../../../packages/client/src/lib/language-shares';
import { monacoLanguageForPath } from '../../../packages/client/src/lib/monaco-language-for-path';
import { parseDelimited } from '../../../packages/client/src/lib/parse-delimited';
import { parseNotebook } from '../../../packages/client/src/lib/parse-notebook';
import { rawFileUrl } from '../../../packages/client/src/lib/raw-file-url';

describe('github code helpers', () => {
  test('language detection by extension and filename', () => {
    expect(monacoLanguageForPath('packages/client/src/index.tsx')).toBe('typescript');
    expect(monacoLanguageForPath('a/b/main.py')).toBe('python');
    expect(monacoLanguageForPath('Dockerfile')).toBe('dockerfile');
    expect(monacoLanguageForPath('Makefile')).toBe('makefile');
    expect(monacoLanguageForPath('notes.unknownext')).toBe('plaintext');
    expect(monacoLanguageForPath('LICENSE')).toBe('plaintext');
  });

  test('preview kind routing', () => {
    expect(filePreviewKind('README.md')).toBe('markdown');
    expect(filePreviewKind('img/logo.PNG')).toBe('image');
    expect(filePreviewKind('data.tsv')).toBe('csv');
    expect(filePreviewKind('nb.ipynb')).toBe('notebook');
    expect(filePreviewKind('doc.pdf')).toBe('pdf');
    expect(filePreviewKind('packages/client/src/main.rs')).toBe('code');
  });

  test('delimited parsing honours quoting and caps', () => {
    expect(parseDelimited('a,b\n"1,2","say ""hi"""\n', ',')).toEqual([
      ['a', 'b'],
      ['1,2', 'say "hi"'],
    ]);
    expect(parseDelimited('a\tb\n1\t2', '\t')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseDelimited('x\n'.repeat(500), ',', 10)).toHaveLength(10);
  });

  test('notebook cells extract with language fallback', () => {
    const cells = parseNotebook(
      JSON.stringify({
        metadata: { language_info: { name: 'python' } },
        cells: [
          { cell_type: 'markdown', source: ['# Title\n'] },
          { cell_type: 'code', source: 'print(1)' },
        ],
      }),
    );
    expect(cells).toEqual([
      { type: 'markdown', source: '# Title\n', language: 'python' },
      { type: 'code', source: 'print(1)', language: 'python' },
    ]);
    expect(parseNotebook('not json')).toEqual([]);
  });

  test('language shares sort, percent and fold the tail', () => {
    const shares = languageShares({ TypeScript: 800, CSS: 150, Shell: 50 }, 2);
    expect(shares).toEqual([
      { name: 'TypeScript', bytes: 800, percent: 80 },
      { name: 'CSS', bytes: 150, percent: 15 },
      { name: 'Other', bytes: 50, percent: 5 },
    ]);
    expect(languageShares({})).toEqual([]);
  });

  test('permalinks, raw urls and clone commands encode paths', () => {
    expect(filePermalink('a/b', 'main', 'packages/client/src/my file.ts', 3, 7)).toBe(
      'https://github.com/a/b/blob/main/packages/client/src/my%20file.ts#L3-L7',
    );
    expect(filePermalink('a/b', 'v1', 'x.ts')).toBe('https://github.com/a/b/blob/v1/x.ts');
    expect(rawFileUrl('a/b', 'main', 'x/y.ts')).toBe(
      'https://raw.githubusercontent.com/a/b/main/x/y.ts',
    );
    expect(cloneCommands('a/b')).toEqual({
      https: 'https://github.com/a/b.git',
      ssh: 'git@github.com:a/b.git',
      cli: 'gh repo clone a/b',
    });
  });

  test('language colours are stable', () => {
    expect(languageColor('TypeScript')).toBe('#3178c6');
    expect(languageColor('Zig')).toBe(languageColor('Zig'));
  });
});
