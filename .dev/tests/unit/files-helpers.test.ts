import { describe, expect, test } from 'bun:test';
import { assertMutablePath } from '../../../src/server/files/assert-mutable-path';
import { fsError } from '../../../src/server/files/fs-error';
import { isIgnoredName } from '../../../src/server/files/is-ignored-name';
import { languageForFile } from '../../../src/server/files/language-for-file';
import { ripgrepExclusions } from '../../../src/server/files/ripgrep-exclusions';
import { ripgrepOptionArgs } from '../../../src/server/files/ripgrep-option-args';
import { WORKSPACE_ROOT } from '../../../src/server/workspace-path';

describe('files helpers', () => {
  test('ignored names', () => {
    for (const name of ['node_modules', '.git', '.postgres-data', 'dist', '.venv', '.venv311']) {
      expect(isIgnoredName(name)).toBe(true);
    }
    expect(isIgnoredName('src')).toBe(false);
  });

  test('language detection', () => {
    expect(languageForFile('src/app.tsx')).toBe('typescriptreact');
    expect(languageForFile('Dockerfile')).toBe('dockerfile');
    expect(languageForFile('.gitignore')).toBe('ignore');
    expect(languageForFile('.env.example')).toBe('dotenv');
    expect(languageForFile('notes.unknownext')).toBe('plaintext');
  });

  test('fs errors map to tRPC codes', () => {
    const enoent = Object.assign(new Error('nope'), { code: 'ENOENT' });
    expect(fsError(enoent, 'a.txt').code).toBe('NOT_FOUND');
    const eexist = Object.assign(new Error('nope'), { code: 'EEXIST' });
    expect(fsError(eexist, 'a.txt').code).toBe('CONFLICT');
    expect(fsError(new Error('boom'), 'a.txt').code).toBe('INTERNAL_SERVER_ERROR');
  });

  test('ripgrep exclusions scope data/ to the app root', () => {
    expect(ripgrepExclusions(WORKSPACE_ROOT)).toContain('!/data/**');
    expect(ripgrepExclusions('/some/repo')).not.toContain('!/data/**');
    expect(ripgrepExclusions('/some/repo')).toContain('!.env.*');
  });

  test('ripgrep option args', () => {
    expect(ripgrepOptionArgs({})).toEqual(['--fixed-strings', '--ignore-case', '--no-follow']);
    expect(
      ripgrepOptionArgs({
        regex: true,
        caseSensitive: true,
        wholeWord: true,
        useIgnoreFiles: false,
        followSymlinks: true,
        include: 'src/**',
        exclude: '**/*.md',
      }),
    ).toEqual([
      '--case-sensitive',
      '--word-regexp',
      '--no-ignore',
      '--follow',
      '-g',
      'src/**',
      '-g',
      '!**/*.md',
    ]);
  });

  test('mutable guard refuses root, env and internal paths', () => {
    expect(() => assertMutablePath('src/a.ts', '/repo')).not.toThrow();
    for (const bad of ['', '.env', '.env.local', '.git/config']) {
      expect(() => assertMutablePath(bad, '/repo')).toThrow();
    }
    expect(() => assertMutablePath('data/x', WORKSPACE_ROOT)).toThrow();
  });
});
