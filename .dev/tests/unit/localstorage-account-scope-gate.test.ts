import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * PLAN row 39: every localStorage key in the client is scoped per
 * account. Raw `localStorage.getItem/setItem/removeItem` access is
 * confined to the scoped-mirror mechanism itself and the enumerated
 * files whose keys are already built from an explicit account
 * identity (or are vendor-generic key props); everything else goes
 * through read/write/removeScopedMirror, which appends the current
 * server+account scope and adopts legacy/anonymous copies once.
 */
const CLIENT_SRC = join(import.meta.dir, '../../../packages/client/src');

/** file -> token proving its keys carry an explicit account identity */
const RAW_ACCESS_ALLOWLIST: Record<string, string> = {
  'lib/account-mirror/read-scoped-mirror.ts': 'accountMirrorKey(baseKey)',
  'lib/account-mirror/write-scoped-mirror.ts': 'accountMirrorKey(baseKey)',
  'lib/account-mirror/remove-scoped-mirror.ts': 'accountMirrorKey(baseKey)',
  'lib/settings-values.ts': 'accountMirrorKey(LOCAL_KEY, userId)',
  'lib/clipboard/load-local-clipboard-history.ts': 'accountMirrorKey(LOCAL_KEY, userId)',
  'lib/clipboard/save-local-clipboard-history.ts': 'accountMirrorKey(LOCAL_KEY',
  'lib/version-history/version-history-store.ts': 'accountMirrorKey(`dockflow-versions:',
  'components/GitHubBrowser/use-github-browser.tsx': 'persistedRouteKey(userId)',
  'components/kicad/schematic-clipboard-store.ts': 'storageKey(accountKey)',
  'panels/TerminalPanel.tsx': 'commandHistoryStorageKey(userId',
  'panels/EditorPanel/part-01.tsx': 'hotExitStorageKey(path)',
  'panels/EditorPanel/part-02.tsx': 'untitledStorageKey()',
  'lib/backup/download-backup-export.ts': 'isCurrentAccountBackupKey(key)',
  // Vendor-generic components: the key is a caller-supplied prop and
  // no app surface passes one today; scoping is the caller's contract.
  'components/hairline/float.tsx': 'storageKey?: string',
  'components/hairline/theme-toggle.tsx': 'storageKey',
  'components/hairline/cookie-banner.tsx': 'storageKey',
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

describe('localStorage account scoping gate (row 39)', () => {
  const files = sourceFiles(CLIENT_SRC);
  const contents = new Map(
    files.map((file) => [relative(CLIENT_SRC, file), readFileSync(file, 'utf8')]),
  );

  test('raw localStorage access lives only in allowlisted scoped files', () => {
    const offenders: string[] = [];
    for (const [file, content] of contents) {
      if (file in RAW_ACCESS_ALLOWLIST) continue;
      for (const match of content.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(/g)) {
        offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test('every allowlisted file still builds keys from its account identity', () => {
    for (const [file, token] of Object.entries(RAW_ACCESS_ALLOWLIST)) {
      expect(contents.get(file), file).toContain(token);
    }
  });

  test('the scoped mirror is the client-wide storage mechanism', () => {
    let scopedCalls = 0;
    for (const content of contents.values()) {
      scopedCalls += [...content.matchAll(/\b(?:read|write|remove)ScopedMirror\(/g)].length;
    }
    // 336 migrated call sites + the mechanism's own definitions.
    expect(scopedCalls).toBeGreaterThan(300);
  });
});
