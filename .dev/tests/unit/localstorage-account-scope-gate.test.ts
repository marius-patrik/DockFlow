import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * PLAN row 38: every localStorage key in the client is scoped per
 * account. This gate is a per-call audit, not a per-file allowlist:
 * every raw web-storage call in the client — direct
 * `localStorage`/`sessionStorage` and indirect calls through an
 * injected `storage`/`store` binding — is enumerated below with the
 * exact key expression it uses and why that call is safe. A new raw
 * call, a changed key expression, or a removed call fails the gate
 * until the audit entry is updated with its justification.
 * Everything not listed goes through read/write/removeScopedMirror,
 * which appends the current server+account scope.
 *
 * Categories:
 * - scoped: key built from the account identity (accountMirrorKey or
 *   an explicit userId/accountKey suffix).
 * - mechanism: the scoped-mirror internals themselves.
 * - legacy: one-time adoption/cleanup of the pre-scoping unscoped
 *   key (read-adopt-remove, or remove on write); never a live store.
 * - device: install/device-level state that must exist before or
 *   across accounts (remote-server registry defines the server
 *   scope itself, known host keys, language-pack registry,
 *   native-update seed/rollback/snapshot).
 * - session: sessionStorage only — transient per-tab state (palette
 *   requests, pending invite token, terminal host hand-off).
 * - vendor: hairline components taking a caller-supplied storageKey
 *   prop; no app surface imports them today, so scoping would be the
 *   caller's contract if one ever does.
 * - backup: export enumeration filtered by isCurrentAccountBackupKey;
 *   restore writes only entries verifyBackupRestore accepted under
 *   the same current-account check.
 * - injected: settings-history honours an explicitly injected
 *   storage (tests); the production path uses the scoped mirror.
 * - non-web: the keychain record store, not web storage.
 */
const CLIENT_SRC = join(import.meta.dir, '../../../packages/client/src');

type Category =
  | 'scoped'
  | 'mechanism'
  | 'legacy'
  | 'device'
  | 'session'
  | 'vendor'
  | 'backup'
  | 'injected'
  | 'non-web';

/** [file :: receiver.op(keyExpression), category] — the audited calls. */
const AUDITED_CALLS: readonly (readonly [string, Category])[] = [
  [
    'components/GitHubBrowser/use-github-browser.tsx :: localStorage.getItem(persistedRouteKey(userId))',
    'scoped',
  ],
  [
    'components/GitHubBrowser/use-github-browser.tsx :: localStorage.setItem(persistedRouteKey(userId))',
    'scoped',
  ],
  ['components/hairline/cookie-banner.tsx :: localStorage.getItem(storageKey)', 'vendor'],
  ['components/hairline/cookie-banner.tsx :: localStorage.getItem(storageKey)', 'vendor'],
  ['components/hairline/cookie-banner.tsx :: localStorage.setItem(storageKey)', 'vendor'],
  ['components/hairline/float.tsx :: localStorage.getItem(key)', 'vendor'],
  ['components/hairline/float.tsx :: localStorage.setItem(storageKey)', 'vendor'],
  ['components/hairline/float.tsx :: localStorage.setItem(storageKey)', 'vendor'],
  ['components/hairline/theme-toggle.tsx :: localStorage.getItem(key)', 'vendor'],
  ['components/hairline/theme-toggle.tsx :: localStorage.setItem(storageKey)', 'vendor'],
  [
    'components/kicad/schematic-clipboard-store.ts :: localStorage.setItem(storageKey(accountKey))',
    'scoped',
  ],
  [
    'components/kicad/schematic-clipboard-store.ts :: localStorage.getItem(storageKey(accountKey))',
    'scoped',
  ],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(key)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(adoptable)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.setItem(key)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.removeItem(adoptable)', 'mechanism'],
  [
    'lib/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  ['lib/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(baseKey)', 'mechanism'],
  [
    'lib/account-mirror/write-scoped-mirror.ts :: localStorage.setItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  ['lib/account-mirror/write-scoped-mirror.ts :: localStorage.removeItem(baseKey)', 'mechanism'],
  [
    'lib/agent-attachments/persisted-attachments-storage.ts :: storage.getItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'lib/agent-attachments/persisted-attachments-storage.ts :: storage.removeItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'lib/agent-attachments/persisted-attachments-storage.ts :: storage.setItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  ['lib/agent-drafts/agent-draft-storage.ts :: storage.getItem(agentDraftsStorageKey())', 'scoped'],
  [
    'lib/agent-drafts/agent-draft-storage.ts :: storage.removeItem(agentDraftsStorageKey())',
    'scoped',
  ],
  ['lib/agent-drafts/agent-draft-storage.ts :: storage.setItem(agentDraftsStorageKey())', 'scoped'],
  ['lib/backup/download-backup-export.ts :: localStorage.getItem(key)', 'backup'],
  ['lib/backup/restore-backup-entries.ts :: storage.setItem(key)', 'backup'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(key)', 'scoped'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(key)', 'scoped'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  [
    'lib/context-chips/persisted-chips-storage.ts :: storage.getItem(persistedChipsKey())',
    'scoped',
  ],
  [
    'lib/context-chips/persisted-chips-storage.ts :: storage.removeItem(persistedChipsKey())',
    'scoped',
  ],
  [
    'lib/context-chips/persisted-chips-storage.ts :: storage.setItem(persistedChipsKey())',
    'scoped',
  ],
  [
    'lib/form-recovery/form-recovery-storage.ts :: storage.getItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'lib/form-recovery/form-recovery-storage.ts :: storage.removeItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'lib/form-recovery/form-recovery-storage.ts :: storage.setItem(formRecoveryStorageKey())',
    'scoped',
  ],
  ['lib/invite-link/pending-invite-token.ts :: storage.getItem(STORAGE_KEY)', 'session'],
  ['lib/invite-link/pending-invite-token.ts :: storage.setItem(STORAGE_KEY)', 'session'],
  ['lib/invite-link/pending-invite-token.ts :: storage.removeItem(STORAGE_KEY)', 'session'],
  [
    'lib/language-pack/language-pack-registry.ts :: storage.getItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  [
    'lib/language-pack/language-pack-registry.ts :: storage.setItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  ['lib/native-update/capture-migration-snapshot.ts :: storage.getItem(key)', 'device'],
  [
    'lib/native-update/clear-update-rollback.ts :: storage.removeItem(ROLLBACK_RECORD_KEY)',
    'device',
  ],
  ['lib/native-update/install-seed.ts :: storage.getItem(SEED_KEY)', 'device'],
  ['lib/native-update/install-seed.ts :: storage.setItem(SEED_KEY)', 'device'],
  ['lib/native-update/mark-rollback-offered.ts :: storage.setItem(ROLLBACK_RECORD_KEY)', 'device'],
  ['lib/native-update/read-update-rollback.ts :: storage.getItem(ROLLBACK_RECORD_KEY)', 'device'],
  ['lib/native-update/record-update-rollback.ts :: storage.setItem(ROLLBACK_RECORD_KEY)', 'device'],
  ['lib/native-update/restore-migration-snapshot.ts :: storage.setItem(key)', 'device'],
  [
    'lib/palette/consume-pending-palette-query.ts :: sessionStorage.getItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-palette-query.ts :: sessionStorage.removeItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-settings-field.ts :: sessionStorage.getItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-settings-field.ts :: sessionStorage.removeItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-settings-tab.ts :: sessionStorage.getItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-settings-tab.ts :: sessionStorage.removeItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  [
    'lib/palette/palette-open-request.ts :: sessionStorage.setItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  [
    'lib/palette/settings-field-request.ts :: sessionStorage.setItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'lib/palette/settings-tab-request.ts :: sessionStorage.setItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  ['lib/panel-states/claim-milestone.ts :: store.getItem(milestoneKey())', 'scoped'],
  ['lib/panel-states/claim-milestone.ts :: store.setItem(milestoneKey())', 'scoped'],
  [
    'lib/panel-ux/query-history-storage.ts :: storage.getItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  [
    'lib/panel-ux/query-history-storage.ts :: storage.removeItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  [
    'lib/panel-ux/query-history-storage.ts :: storage.setItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  [
    'lib/remote-servers/remote-server-store.ts :: storage.getItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'lib/remote-servers/remote-server-store.ts :: storage.setItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'lib/remote-servers/ssh-login/known-host-keys.ts :: storage.getItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  [
    'lib/remote-servers/ssh-login/known-host-keys.ts :: storage.setItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  ['lib/settings-history/settings-history-store.ts :: storage.getItem(STORAGE_KEY)', 'injected'],
  ['lib/settings-history/settings-history-store.ts :: storage.setItem(STORAGE_KEY)', 'injected'],
  ['lib/settings-values.ts :: localStorage.getItem(key)', 'scoped'],
  ['lib/settings-values.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/settings-values.ts :: localStorage.setItem(key)', 'scoped'],
  ['lib/settings-values.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/settings-values.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/settings-values.ts :: localStorage.setItem(accountMirrorKey(LOCAL_KEY, userId))', 'scoped'],
  ['lib/settings-values.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  [
    'lib/version-history/version-history-store.ts :: localStorage.getItem(storageKey(surface, id))',
    'scoped',
  ],
  [
    'lib/version-history/version-history-store.ts :: localStorage.setItem(storageKey(surface, id))',
    'scoped',
  ],
  ['panels/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))', 'scoped'],
  [
    'panels/EditorPanel/part-01.tsx :: localStorage.removeItem(legacyHotExitStorageKey(path))',
    'legacy',
  ],
  ['panels/EditorPanel/part-01.tsx :: localStorage.getItem(hotExitStorageKey(path))', 'scoped'],
  ['panels/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))', 'scoped'],
  ['panels/EditorPanel/part-01.tsx :: localStorage.setItem(hotExitStorageKey(path))', 'scoped'],
  ['panels/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))', 'scoped'],
  ['panels/EditorPanel/part-02.tsx :: localStorage.removeItem(UNTITLED_KEY)', 'legacy'],
  ['panels/EditorPanel/part-02.tsx :: localStorage.getItem(untitledStorageKey())', 'scoped'],
  ['panels/EditorPanel/part-02.tsx :: localStorage.removeItem(untitledStorageKey())', 'scoped'],
  ['panels/EditorPanel/part-02.tsx :: localStorage.setItem(untitledStorageKey())', 'scoped'],
  ['panels/KeychainPanel/use-keychain-panel.tsx :: store.removeItem(record.id)', 'non-web'],
  [
    "panels/RemotePanel/use-remote-panel.tsx :: sessionStorage.setItem('dockflow-terminal-host')",
    'session',
  ],
  [
    'panels/TerminalPanel.tsx :: localStorage.setItem(commandHistoryStorageKey(userIdRef.current))',
    'scoped',
  ],
  ['panels/TerminalPanel.tsx :: localStorage.getItem(commandHistoryStorageKey(userId))', 'scoped'],
  ['panels/TerminalPanel.tsx :: localStorage.getItem(scrollbackKey)', 'scoped'],
  ['panels/TerminalPanel.tsx :: localStorage.setItem(scrollbackKey)', 'scoped'],
  ["panels/TerminalPanel.tsx :: sessionStorage.getItem('dockflow-terminal-host')", 'session'],
  [
    'panels/TerminalPanel.tsx :: localStorage.getItem(commandHistoryStorageKey(userIdRef.current))',
    'scoped',
  ],
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

/** Every raw storage call as `file :: receiver.op(firstArg)`. */
function rawStorageCalls(contents: Map<string, string>): string[] {
  const calls: string[] = [];
  const pattern =
    /\b(?:window\.)?(localStorage|sessionStorage|storage|store)\??\.(getItem|setItem|removeItem)\(/g;
  for (const [file, content] of contents) {
    for (const match of content.matchAll(pattern)) {
      const start = match.index + match[0].length;
      let depth = 0;
      let end = start;
      while (end < content.length) {
        const char = content[end]!;
        if (char === '(' || char === '[' || char === '{') depth += 1;
        else if (char === ')' || char === ']' || char === '}') {
          if (depth === 0) break;
          depth -= 1;
        } else if (char === ',' && depth === 0) break;
        end += 1;
      }
      const arg = content.slice(start, end).replace(/\s+/g, ' ').trim();
      calls.push(`${file} :: ${match[1]}.${match[2]}(${arg})`);
    }
  }
  return calls;
}

describe('localStorage account scoping gate (row 38)', () => {
  const files = sourceFiles(CLIENT_SRC);
  const contents = new Map(
    files.map((file) => [relative(CLIENT_SRC, file), readFileSync(file, 'utf8')]),
  );

  test('every raw storage call is individually audited with its key expression', () => {
    const actual = rawStorageCalls(contents).sort();
    const audited = AUDITED_CALLS.map(([entry]) => entry).sort();
    expect(actual).toEqual(audited);
  });

  test('no storage enumeration or clearing outside the backup export', () => {
    const offenders: string[] = [];
    for (const [file, content] of contents) {
      for (const match of content.matchAll(
        /(?:localStorage|sessionStorage)\.(?:clear|key|length)\b|(?:localStorage|sessionStorage)\[/g,
      )) {
        if (file === 'lib/backup/download-backup-export.ts') continue;
        offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test('the scoped mirror is the client-wide storage mechanism', () => {
    let scopedCalls = 0;
    for (const content of contents.values()) {
      scopedCalls += [...content.matchAll(/\b(?:read|write|remove)ScopedMirror\(/g)].length;
    }
    expect(scopedCalls).toBeGreaterThan(300);
  });
});
