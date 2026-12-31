import { describe, expect, test } from 'bun:test';
import { isBinaryFileName } from '../../../packages/client/src/lib/is-binary-file-name';
import { saveLayoutWithConflictChoice } from '../../../packages/client/src/lib/sync-conflict/save-layout-with-conflict-choice';
import { pendingSyncConflict } from '../../../packages/lib/src/sync-conflict/pending-sync-conflict';
import { isEnvFile } from '../../../packages/server/src/workspace-path';

describe('secret files are hidden/refused like env files', () => {
  test('runner credential and key files count as secret', () => {
    expect(isEnvFile('.credentials')).toBe(true);
    expect(isEnvFile('.credentials_rsaparams')).toBe(true);
    expect(isEnvFile('sub/.netrc')).toBe(true);
    expect(isEnvFile('id_ed25519')).toBe(true);
    expect(isEnvFile('cert.pem')).toBe(true);
    expect(isEnvFile('.env.example')).toBe(false);
    expect(isEnvFile('packages/client/src/index.ts')).toBe(false);
    expect(isEnvFile('id_ed25519.pub')).toBe(false);
  });
});

describe('intent prefetch skips binary names', () => {
  test('binary extensions are recognised, text is not', () => {
    expect(isBinaryFileName('run.exe')).toBe(true);
    expect(isBinaryFileName('icon.png')).toBe(true);
    expect(isBinaryFileName('icon.ico')).toBe(true);
    expect(isBinaryFileName('icon.icns')).toBe(true);
    expect(isBinaryFileName('archive.zip')).toBe(true);
    expect(isBinaryFileName('notes.md')).toBe(false);
    expect(isBinaryFileName('Makefile')).toBe(false);
  });
});

describe('layout conflict arrives as data, not an HTTP error', () => {
  test('conflict outcome records the choice and reports conflict', async () => {
    await expect(
      saveLayoutWithConflictChoice(
        async () => ({
          updatedAt: '2026-12-29T01:00:00Z',
          conflict: { data: { panels: ['server'] }, updatedAt: '2026-12-29T01:00:00Z' },
        }),
        async () => ({ data: null, updatedAt: null }),
        { panels: ['mine'] },
        '2026-12-29T00:00:00Z',
      ),
    ).rejects.toThrow(/conflict/i);
    expect(pendingSyncConflict()?.serverUpdatedAt).toBe('2026-12-29T01:00:00Z');
  });

  test('clean save outcome passes through', async () => {
    const outcome = await saveLayoutWithConflictChoice(
      async () => ({ updatedAt: '2026-12-29T02:00:00Z', conflict: null }),
      async () => ({ data: null, updatedAt: null }),
      { panels: ['mine'] },
      undefined,
    );
    expect(outcome).toEqual({ updatedAt: '2026-12-29T02:00:00Z', version: null, outcome: 'saved' });
  });
});
