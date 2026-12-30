import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setCurrentAccount as setLibCurrentAccount } from '@dockflow/lib/account-epoch';
import {
  hotExitRestore,
  hotExitStorageKey,
  serializeHotExitDraft,
} from '@dockflow/plugin-preferences/functions/hot-exit-draft';
import { capScrollbackLines } from '@dockflow/plugin-terminal/functions/cap-scrollback-lines';
import { parseScrollback } from '@dockflow/plugin-terminal/functions/parse-scrollback';
import { serializeScrollback } from '@dockflow/plugin-terminal/functions/serialize-scrollback';
import { setCurrentAccount as setClientCurrentAccount } from '../../../packages/client/src/lib/set-current-account';

// Two account-identity copies exist (client + @dockflow/lib); the
// hot-exit key reads the lib copy, so sign-in stamps both, exactly
// as the app shell does (see account-scoped-mirror.test.ts).
function setCurrentAccount(userId: string | null): void {
  setClientCurrentAccount(userId);
  setLibCurrentAccount(userId);
}

import { isTrashEntryId } from '../../../packages/server/src/file-trash/is-trash-entry-id';
import { isTrashExpired } from '../../../packages/server/src/file-trash/is-trash-expired';
import { moveToTrash } from '../../../packages/server/src/file-trash/move-to-trash';
import { parseTrashMetadata } from '../../../packages/server/src/file-trash/parse-trash-metadata';
import { readTrashEntries } from '../../../packages/server/src/file-trash/read-trash-entries';
import { restoreTrashEntry } from '../../../packages/server/src/file-trash/restore-trash-entry';
import { snapshotToTrash } from '../../../packages/server/src/file-trash/snapshot-to-trash';
import { trashRootForUser } from '../../../packages/server/src/file-trash/trash-root-for-user';

describe('file trash (UX §12)', () => {
  test('ids, expiry and metadata parse fail closed', () => {
    expect(isTrashEntryId('abc123-def45678')).toBe(true);
    expect(isTrashEntryId('../escape')).toBe(false);
    expect(isTrashExpired(new Date(0).toISOString(), 31 * 24 * 60 * 60 * 1000)).toBe(true);
    expect(isTrashExpired(new Date(1000).toISOString(), 2000)).toBe(false);
    expect(parseTrashMetadata('{"id":"../x"}')).toBeNull();
    expect(parseTrashMetadata('not json')).toBeNull();
  });

  test('delete moves to trash and restore brings the bytes back', async () => {
    const userId = `test-trash-${Date.now()}`;
    const repo = await mkdtemp(path.join(tmpdir(), 'dockflow-trash-'));
    try {
      await writeFile(path.join(repo, 'note.txt'), 'precious', 'utf8');
      const meta = await moveToTrash({
        userId,
        absPath: path.join(repo, 'note.txt'),
        originalPath: 'note.txt',
        repoRoot: repo,
        origin: 'delete',
      });
      await expect(stat(path.join(repo, 'note.txt'))).rejects.toThrow();
      expect((await readTrashEntries(userId)).map((entry) => entry.id)).toEqual([meta.id]);
      const restored = await restoreTrashEntry(userId, meta.id);
      expect(restored.path).toBe('note.txt');
      expect(await readFile(path.join(repo, 'note.txt'), 'utf8')).toBe('precious');
      expect(await readTrashEntries(userId)).toEqual([]);
    } finally {
      await rm(repo, { recursive: true, force: true });
      await rm(trashRootForUser(userId), { recursive: true, force: true });
    }
  });

  test('discard snapshot restores over the HEAD copy only when asked', async () => {
    const userId = `test-snapshot-${Date.now()}`;
    const repo = await mkdtemp(path.join(tmpdir(), 'dockflow-snapshot-'));
    try {
      await writeFile(path.join(repo, 'code.ts'), 'my edits', 'utf8');
      const meta = await snapshotToTrash({
        userId,
        absPath: path.join(repo, 'code.ts'),
        originalPath: 'code.ts',
        repoRoot: repo,
        origin: 'git-discard',
      });
      await writeFile(path.join(repo, 'code.ts'), 'HEAD version', 'utf8');
      await expect(restoreTrashEntry(userId, meta.id)).rejects.toThrow();
      await restoreTrashEntry(userId, meta.id, { overwrite: true });
      expect(await readFile(path.join(repo, 'code.ts'), 'utf8')).toBe('my edits');
    } finally {
      await rm(repo, { recursive: true, force: true });
      await rm(trashRootForUser(userId), { recursive: true, force: true });
    }
  });
});

describe('terminal scrollback recovery (UX §12)', () => {
  test('caps lines, round-trips and expires', () => {
    const lines = Array.from({ length: 900 }, (_, i) => `line ${i}`);
    expect(capScrollbackLines([...lines, '', '  '])).toHaveLength(500);
    const raw = serializeScrollback(['hello', 'world', ''], 1000);
    expect(parseScrollback(raw, 2000)).toEqual(['hello', 'world']);
    expect(parseScrollback(raw, 1000 + 8 * 24 * 60 * 60 * 1000)).toEqual([]);
    expect(parseScrollback('junk', 2000)).toEqual([]);
  });
});

describe('hot-exit buffers (UX §12)', () => {
  test('keys are account-scoped and drafts expire', () => {
    setCurrentAccount('user-one');
    const first = hotExitStorageKey('packages/client/src/a.ts');
    setCurrentAccount('user-two');
    const second = hotExitStorageKey('packages/client/src/a.ts');
    setCurrentAccount(null);
    expect(first).not.toBe(second);
    expect(first).toContain('user-one');
    const raw = serializeHotExitDraft('draft', 1000);
    expect(hotExitRestore(raw, 'disk', 2000)).toBe('draft');
    expect(hotExitRestore(raw, 'disk', 1000 + 31 * 24 * 60 * 60 * 1000)).toBeNull();
  });
});
