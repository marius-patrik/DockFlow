import { describe, expect, test } from 'bun:test';
import { slugifyName } from '../../../packages/client/src/lib/smart-defaults/slugify-name';
import { suggestBranchName } from '../../../packages/client/src/lib/smart-defaults/suggest-branch-name';
import { suggestFileName } from '../../../packages/client/src/lib/smart-defaults/suggest-file-name';
import { suggestFolderName } from '../../../packages/client/src/lib/smart-defaults/suggest-folder-name';
import { suggestTableName } from '../../../packages/client/src/lib/smart-defaults/suggest-table-name';
import { uniqueName } from '../../../packages/client/src/lib/smart-defaults/unique-name';

const file = (name: string) => ({ name, type: 'file' as const });
const folder = (name: string) => ({ name, type: 'directory' as const });

describe('slugifyName', () => {
  test('folds diacritics and separators', () => {
    expect(slugifyName('Opraviť prihlásenie používateľa')).toBe('opravit-prihlasenie-pouzivatela');
    expect(slugifyName('  Hello,  World! ')).toBe('hello-world');
    expect(slugifyName('My Table Name', '_')).toBe('my_table_name');
  });

  test('junk slugs to empty', () => {
    expect(slugifyName('')).toBe('');
    expect(slugifyName('!!!')).toBe('');
    // @ts-expect-error junk tolerance is part of the contract
    expect(slugifyName(null)).toBe('');
  });
});

describe('uniqueName', () => {
  test('free base passes through, collisions number from 2', () => {
    expect(uniqueName('untitled', [])).toBe('untitled');
    expect(uniqueName('untitled', ['untitled'])).toBe('untitled-2');
    expect(uniqueName('untitled', ['untitled', 'untitled-2'])).toBe('untitled-3');
  });

  test('case-insensitive and skips taken numbers', () => {
    expect(uniqueName('Untitled', ['untitled'])).toBe('Untitled-2');
    expect(uniqueName('new_table', ['new_table', 'new_table_3'], '_')).toBe('new_table_2');
  });
});

describe('suggestFileName', () => {
  test('majority sibling extension wins', () => {
    expect(
      suggestFileName({ siblings: [file('a.ts'), file('b.ts'), file('c.md'), folder('sub')] }),
    ).toBe('untitled.ts');
  });

  test('dotfiles and extensionless files do not vote; ties are deterministic', () => {
    expect(suggestFileName({ siblings: [file('.gitignore'), file('LICENSE')] })).toBe('untitled');
    expect(suggestFileName({ siblings: [file('a.md'), file('b.css')] })).toBe('untitled.css');
  });

  test('active file extension is the fallback', () => {
    expect(suggestFileName({ siblings: [], activeFileName: 'notes.md' })).toBe('untitled.md');
    expect(suggestFileName({})).toBe('untitled');
  });

  test('collisions number the stem, folders count as taken', () => {
    expect(suggestFileName({ siblings: [file('untitled.ts'), file('x.ts')] })).toBe(
      'untitled-2.ts',
    );
    expect(suggestFileName({ siblings: [folder('untitled')] })).toBe('untitled-2');
    expect(suggestFileName({ siblings: [folder('untitled'), file('a.ts')] })).toBe('untitled.ts');
    expect(suggestFileName({ siblings: [file('untitled')] })).toBe('untitled-2');
  });
});

describe('suggestFolderName', () => {
  test('new-folder, uniquified against files and folders', () => {
    expect(suggestFolderName([])).toBe('new-folder');
    expect(suggestFolderName([folder('new-folder'), file('new-folder-2')])).toBe('new-folder-3');
  });
});

describe('suggestBranchName', () => {
  test('conventional commit prefix becomes the branch prefix', () => {
    expect(suggestBranchName({ commitMessage: 'fix: login redirect loop' })).toBe(
      'fix/login-redirect-loop',
    );
    expect(suggestBranchName({ commitMessage: 'feat(auth): add passkeys' })).toBe(
      'feat/add-passkeys',
    );
  });

  test('plain message uses the repo prefix style', () => {
    expect(
      suggestBranchName({
        commitMessage: 'Add export button',
        existingBranches: ['feature/a', 'feature/b', 'fix/c', 'main'],
      }),
    ).toBe('feature/add-export-button');
    expect(suggestBranchName({ commitMessage: 'Add export button' })).toBe(
      'feat/add-export-button',
    );
  });

  test('changed paths name it when there is no message', () => {
    expect(suggestBranchName({ changedPaths: ['src/a.ts', 'src/b.ts'] })).toBe('feat/src-changes');
    expect(suggestBranchName({ changedPaths: ['src/a.ts', 'docs/b.md'] })).toBe('new-branch');
  });

  test('uniquified and ref-safe', () => {
    expect(
      suggestBranchName({
        commitMessage: 'fix: login',
        existingBranches: ['fix/login', 'fix/login-2'],
      }),
    ).toBe('fix/login-3');
    const long = suggestBranchName({ commitMessage: `feat: ${'word '.repeat(30)}` });
    expect(long.length).toBeLessThanOrEqual(64);
    expect(long.endsWith('-')).toBe(false);
    expect(suggestBranchName({})).toBe('new-branch');
  });
});

describe('suggestTableName', () => {
  test('new_table, uniquified snake_case', () => {
    expect(suggestTableName([])).toBe('new_table');
    expect(suggestTableName(['users', 'new_table'])).toBe('new_table_2');
    expect(suggestTableName(['NEW_TABLE'])).toBe('new_table_2');
    expect(suggestTableName()).toBe('new_table');
  });
});
