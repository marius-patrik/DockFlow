import { describe, expect, test } from 'bun:test';
import { resolveGitBlameEditorDecoration } from '@dockflow/lib/workbench-options/resolve-settings-batch5';
import { formatBlameDecoration } from '@dockflow/plugin-git/functions/git-blame/format-blame-decoration';
import { parseBlamePorcelain } from '@dockflow/plugin-git/functions/git-blame/parse-blame-porcelain';
import {
  hotExitEnabled,
  hotExitRestore,
  hotExitStorageKey,
  serializeHotExitDraft,
} from '@dockflow/plugin-preferences/functions/hot-exit-draft';
import { resolveFilesEncoding } from '@dockflow/plugin-preferences/functions/resolve-files-encoding';
import { watchBroadcastMatters } from '@dockflow/plugin-preferences/functions/watcher-exclude';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import schemaJsonYaml from '../../../settings.yaml';

interface SettingsSchemaDoc {
  sections: Array<{ fields: Array<{ key: string }> }>;
}
const schemaJson = parseYaml<SettingsSchemaDoc>(schemaJsonYaml);

const KEYS = [
  'files.encoding',
  'files.hotExit',
  'files.watcherExclude',
  'git.blame.editorDecoration.enabled',
] as const;

describe('files.encoding', () => {
  test('valid values pass, junk resolves to utf8', () => {
    expect(resolveFilesEncoding('windows1250')).toBe('windows1250');
    expect(resolveFilesEncoding('utf16le')).toBe('utf16le');
    expect(resolveFilesEncoding('latin1')).toBe('utf8');
    expect(resolveFilesEncoding(undefined)).toBe('utf8');
    expect(resolveFilesEncoding(42)).toBe('utf8');
  });
});

describe('files.hotExit', () => {
  test('modes and restore decision', () => {
    expect(hotExitEnabled('onExit')).toBe(true);
    expect(hotExitEnabled('onExitAndWindowClose')).toBe(true);
    expect(hotExitEnabled('off')).toBe(false);
    expect(hotExitEnabled('junk')).toBe(false);
    const raw = serializeHotExitDraft('draft text', 123);
    expect(hotExitRestore(raw, 'disk text', 1000)).toBe('draft text');
    expect(hotExitRestore(raw, 'draft text', 1000)).toBeNull();
    expect(hotExitRestore('not json', 'disk')).toBeNull();
    expect(hotExitRestore(null, 'disk')).toBeNull();
    expect(hotExitStorageKey('src/a.ts')).toBe('dockflow.hotExit.src/a.ts:anonymous');
    expect(serializeHotExitDraft('x'.repeat(1_000_001), 0)).toBeNull();
  });
});

describe('files.watcherExclude', () => {
  test('all-excluded broadcasts do not matter, others do', () => {
    const setting = '**/.git/objects/**,**/node_modules/**';
    expect(watchBroadcastMatters(['.git/objects/ab/cd'], setting)).toBe(false);
    expect(watchBroadcastMatters(['node_modules/x/index.js'], setting)).toBe(false);
    expect(watchBroadcastMatters(['.git/objects/ab/cd', 'src/a.ts'], setting)).toBe(true);
    expect(watchBroadcastMatters(['src/a.ts'], setting)).toBe(true);
    expect(watchBroadcastMatters([], setting)).toBe(true);
    expect(watchBroadcastMatters(undefined, setting)).toBe(true);
    expect(watchBroadcastMatters(['node_modules/x'], '')).toBe(true);
  });
});

const PORCELAIN = [
  `${'a'.repeat(40)} 1 1 2`,
  'author Alex',
  'author-mail <p@example.com>',
  'author-time 1700000000',
  'summary first commit',
  'filename src/a.ts',
  '\tline one',
  // Real porcelain: group size and author fields appear only on the
  // first line of a commit group; later lines carry three header fields.
  `${'a'.repeat(40)} 2 2`,
  '\tline two',
  `${'0'.repeat(40)} 3 3 1`,
  'author Not Committed Yet',
  'author-time 1700001000',
  'summary Version of src/a.ts from src/a.ts',
  '\tline three',
  '',
].join('\n');

describe('git blame', () => {
  test('parses porcelain incl. repeated-commit and uncommitted lines', () => {
    const lines = parseBlamePorcelain(PORCELAIN);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({ line: 1, author: 'Alex', summary: 'first commit' });
    expect(lines[1]).toMatchObject({ line: 2, author: 'Alex', time: 1700000000 });
    expect(lines[2]?.hash).toBe('0'.repeat(40));
    expect(parseBlamePorcelain('')).toEqual([]);
    expect(parseBlamePorcelain('garbage\n\tnope')).toEqual([]);
  });

  test('editor decoration resolver: only true enables, junk is stock off', () => {
    expect(resolveGitBlameEditorDecoration(true)).toBe(true);
    expect(resolveGitBlameEditorDecoration(false)).toBe(false);
    expect(resolveGitBlameEditorDecoration(undefined)).toBe(false);
    expect(resolveGitBlameEditorDecoration('true')).toBe(false);
    expect(resolveGitBlameEditorDecoration(1)).toBe(false);
  });

  test('formats decoration text', () => {
    const lines = parseBlamePorcelain(PORCELAIN);
    expect(formatBlameDecoration(lines[0], 1700000000 + 7200)).toBe(
      'Alex, 2 hours ago • first commit',
    );
    expect(formatBlameDecoration(lines[0], 1700000000 + 86400 * 3, 'cs')).toBe(
      'Alex, před 3 dny • first commit',
    );
    expect(formatBlameDecoration(lines[0], 1700000000 + 86400 * 3, 'sk')).toBe(
      'Alex, pred 3 dňami • first commit',
    );
    expect(formatBlameDecoration(lines[2], 1700001000)).toBe('Not committed yet');
    expect(formatBlameDecoration(lines[2], 1700001000, 'cs', 'Zatím nepotvrzeno')).toBe(
      'Zatím nepotvrzeno',
    );
    expect(formatBlameDecoration(undefined, 0)).toBeNull();
  });
});

describe('settings contract', () => {
  test('keys exist in schema, workspace list and theme-managed keys', () => {
    const schemaKeys = new Set(
      schemaJson.sections.flatMap((section) => section.fields.map((field) => field.key)),
    );
    for (const key of KEYS) {
      expect(schemaKeys.has(key)).toBe(true);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });
});
