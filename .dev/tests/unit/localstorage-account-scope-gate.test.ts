import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * PLAN row 38: every localStorage key in the client, lib and
 * extracted plugins is scoped per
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
 * Hairline components taking a caller-supplied storageKey prop use
 * that prop as the scoped-mirror base key, so they need no entry.
 * - backup: export enumeration filtered by isCurrentAccountBackupKey;
 *   restore writes only entries verifyBackupRestore accepted under
 *   the same current-account check.
 * - non-web: the keychain record store, not web storage.
 */
const CLIENT_SRC = join(import.meta.dir, '../../../packages/client/src');
const LIB_SRC = join(import.meta.dir, '../../../packages/lib/src');
const PLUGIN_DIAGRAM = join(import.meta.dir, '../../../plugins/diagram');
const PLUGIN_TERMINAL = join(import.meta.dir, '../../../plugins/terminal');
const PLUGIN_KEYCHAIN = join(import.meta.dir, '../../../plugins/keychain');
const PLUGIN_DOCUMENT = join(import.meta.dir, '../../../plugins/document');
const PLUGIN_FORGE = join(import.meta.dir, '../../../plugins/forge');
const PLUGIN_PCB = join(import.meta.dir, '../../../plugins/pcb');
const PLUGIN_SHEET = join(import.meta.dir, '../../../plugins/sheet');
const PLUGIN_VECTOR = join(import.meta.dir, '../../../plugins/vector');
const PLUGIN_REMOTE = join(import.meta.dir, '../../../plugins/remote');
const PLUGIN_AGENT = join(import.meta.dir, '../../../plugins/agent');
const PLUGIN_CODE = join(import.meta.dir, '../../../plugins/code');

type Category = 'scoped' | 'mechanism' | 'legacy' | 'device' | 'session' | 'backup' | 'non-web';

/** [file :: receiver.op(keyExpression), category] — the audited calls. */
const AUDITED_CALLS: readonly (readonly [string, Category])[] = [
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(adoptable)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(key)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.removeItem(adoptable)', 'mechanism'],
  ['lib/account-mirror/read-scoped-mirror.ts :: localStorage.setItem(key)', 'mechanism'],
  [
    'lib/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  ['lib/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(baseKey)', 'mechanism'],
  ['lib/account-mirror/write-scoped-mirror.ts :: localStorage.removeItem(baseKey)', 'mechanism'],
  [
    'lib/account-mirror/write-scoped-mirror.ts :: localStorage.setItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  ['lib/backup/download-backup-export.ts :: localStorage.getItem(key)', 'backup'],
  ['lib/backup/restore-backup-entries.ts :: storage.setItem(key)', 'backup'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(key)', 'scoped'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/load-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(key)', 'scoped'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  ['lib/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)', 'scoped'],
  [
    'packages/lib/src/context-chips/load-persisted-chips.ts :: storage.getItem(persistedChipsKey())',
    'scoped',
  ],
  [
    'packages/lib/src/context-chips/save-persisted-chips.ts :: storage.removeItem(persistedChipsKey())',
    'scoped',
  ],
  [
    'packages/lib/src/context-chips/save-persisted-chips.ts :: storage.setItem(persistedChipsKey())',
    'scoped',
  ],
  ['lib/deep-links/pending-deep-links.ts :: storage.getItem(PENDING_DEEP_LINKS_KEY)', 'session'],
  ['lib/deep-links/pending-deep-links.ts :: storage.removeItem(PENDING_DEEP_LINKS_KEY)', 'session'],
  ['lib/deep-links/pending-deep-links.ts :: storage.setItem(PENDING_DEEP_LINKS_KEY)', 'session'],
  [
    'lib/form-recovery/load-form-recovery.ts :: storage.getItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'lib/form-recovery/save-form-recovery.ts :: storage.removeItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'lib/form-recovery/save-form-recovery.ts :: storage.setItem(formRecoveryStorageKey())',
    'scoped',
  ],
  ['lib/invite-link/clear-pending-invite-token.ts :: storage.removeItem(STORAGE_KEY)', 'session'],
  ['lib/invite-link/pending-invite-token.ts :: storage.getItem(STORAGE_KEY)', 'session'],
  ['lib/invite-link/set-pending-invite-token.ts :: storage.setItem(STORAGE_KEY)', 'session'],
  [
    'lib/language-pack/load-language-packs.ts :: storage.getItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  [
    'lib/language-pack/save-language-packs.ts :: storage.setItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  ['lib/load-local-settings.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/load-local-settings.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['lib/load-local-settings.ts :: localStorage.getItem(key)', 'scoped'],
  ['lib/load-local-settings.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['lib/load-local-settings.ts :: localStorage.setItem(key)', 'scoped'],
  [
    'lib/palette/consume-pending-palette-query.ts :: sessionStorage.getItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  [
    'lib/palette/consume-pending-palette-query.ts :: sessionStorage.removeItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  [
    'lib/palette/palette-open-request.ts :: sessionStorage.setItem(PENDING_PALETTE_QUERY_KEY)',
    'session',
  ],
  ['lib/save-local-settings.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  [
    'lib/save-local-settings.ts :: localStorage.setItem(accountMirrorKey(LOCAL_KEY, userId))',
    'scoped',
  ],
  [
    'lib/version-history/load-versions.ts :: localStorage.getItem(storageKey(surface, id))',
    'scoped',
  ],
  [
    'lib/version-history/record-version.ts :: localStorage.setItem(storageKey(surface, id))',
    'scoped',
  ],
  [
    'packages/lib/src/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(adoptable)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/read-scoped-mirror.ts :: localStorage.getItem(key)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/read-scoped-mirror.ts :: localStorage.removeItem(adoptable)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/read-scoped-mirror.ts :: localStorage.setItem(key)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/remove-scoped-mirror.ts :: localStorage.removeItem(baseKey)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/write-scoped-mirror.ts :: localStorage.removeItem(baseKey)',
    'mechanism',
  ],
  [
    'packages/lib/src/account-mirror/write-scoped-mirror.ts :: localStorage.setItem(accountMirrorKey(baseKey))',
    'mechanism',
  ],
  [
    'packages/lib/src/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)',
    'legacy',
  ],
  [
    'packages/lib/src/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(LOCAL_KEY)',
    'legacy',
  ],
  [
    'packages/lib/src/clipboard/load-local-clipboard-history.ts :: localStorage.getItem(key)',
    'scoped',
  ],
  [
    'packages/lib/src/clipboard/load-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)',
    'legacy',
  ],
  [
    'packages/lib/src/clipboard/load-local-clipboard-history.ts :: localStorage.setItem(key)',
    'scoped',
  ],
  [
    'packages/lib/src/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(LOCAL_KEY)',
    'legacy',
  ],
  [
    'packages/lib/src/clipboard/save-local-clipboard-history.ts :: localStorage.removeItem(key)',
    'scoped',
  ],
  [
    'packages/lib/src/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)',
    'scoped',
  ],
  [
    'packages/lib/src/clipboard/save-local-clipboard-history.ts :: localStorage.setItem(key)',
    'scoped',
  ],
  [
    'packages/lib/src/form-recovery/form-recovery-storage.ts :: storage.getItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'packages/lib/src/form-recovery/form-recovery-storage.ts :: storage.removeItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'packages/lib/src/form-recovery/form-recovery-storage.ts :: storage.setItem(formRecoveryStorageKey())',
    'scoped',
  ],
  [
    'packages/lib/src/language-pack/language-pack-registry.ts :: storage.getItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  [
    'packages/lib/src/language-pack/language-pack-registry.ts :: storage.setItem(LANGUAGE_PACK_REGISTRY_KEY)',
    'device',
  ],
  [
    'packages/lib/src/palette/consume-pending-settings-field.ts :: sessionStorage.getItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'packages/lib/src/palette/consume-pending-settings-field.ts :: sessionStorage.removeItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'packages/lib/src/palette/consume-pending-settings-tab.ts :: sessionStorage.getItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  [
    'packages/lib/src/palette/consume-pending-settings-tab.ts :: sessionStorage.removeItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  [
    'packages/lib/src/palette/settings-field-request.ts :: sessionStorage.setItem(PENDING_SETTINGS_FIELD_KEY)',
    'session',
  ],
  [
    'packages/lib/src/palette/settings-tab-request.ts :: sessionStorage.setItem(PENDING_SETTINGS_TAB_KEY)',
    'session',
  ],
  ['packages/lib/src/panel-states/claim-milestone.ts :: store.getItem(milestoneKey())', 'scoped'],
  ['packages/lib/src/panel-states/claim-milestone.ts :: store.setItem(milestoneKey())', 'scoped'],
  [
    'packages/lib/src/panel-ux/load-query-history-store.ts :: storage.getItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  [
    'packages/lib/src/panel-ux/save-query-history-store.ts :: storage.removeItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  [
    'packages/lib/src/panel-ux/save-query-history-store.ts :: storage.setItem(accountMirrorKey(STORAGE_KEY))',
    'scoped',
  ],
  ['packages/lib/src/settings-values.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['packages/lib/src/settings-values.ts :: localStorage.getItem(LOCAL_KEY)', 'legacy'],
  ['packages/lib/src/settings-values.ts :: localStorage.getItem(key)', 'scoped'],
  ['packages/lib/src/settings-values.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  ['packages/lib/src/settings-values.ts :: localStorage.removeItem(LOCAL_KEY)', 'legacy'],
  [
    'packages/lib/src/settings-values.ts :: localStorage.setItem(accountMirrorKey(LOCAL_KEY, userId))',
    'scoped',
  ],
  ['packages/lib/src/settings-values.ts :: localStorage.setItem(key)', 'scoped'],
  [
    'packages/lib/src/version-history/version-history-store.ts :: localStorage.getItem(storageKey(surface, id))',
    'scoped',
  ],
  [
    'packages/lib/src/version-history/version-history-store.ts :: localStorage.setItem(storageKey(surface, id))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/load-persisted-attachments.ts :: storage.getItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/persisted-attachments-storage.ts :: storage.getItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/persisted-attachments-storage.ts :: storage.removeItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/persisted-attachments-storage.ts :: storage.setItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/write-persisted-attachments.ts :: storage.removeItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-attachments/write-persisted-attachments.ts :: storage.setItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY))',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/agent-draft-storage.ts :: storage.getItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/agent-draft-storage.ts :: storage.removeItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/agent-draft-storage.ts :: storage.setItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/load-agent-drafts.ts :: storage.getItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/save-agent-drafts.ts :: storage.removeItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/agent/functions/agent-drafts/save-agent-drafts.ts :: storage.setItem(agentDraftsStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.getItem(hotExitStorageKey(path))',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.removeItem(hotExitStorageKey(path))',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.removeItem(legacyHotExitStorageKey(path))',
    'legacy',
  ],
  [
    'plugins/code/components/EditorPanel/part-01.tsx :: localStorage.setItem(hotExitStorageKey(path))',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-02.tsx :: localStorage.getItem(untitledStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-02.tsx :: localStorage.removeItem(UNTITLED_KEY)',
    'legacy',
  ],
  [
    'plugins/code/components/EditorPanel/part-02.tsx :: localStorage.removeItem(untitledStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/part-02.tsx :: localStorage.setItem(untitledStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/untitled-code-editor.tsx :: localStorage.getItem(untitledStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/untitled-code-editor.tsx :: localStorage.removeItem(UNTITLED_KEY)',
    'legacy',
  ],
  [
    'plugins/code/components/EditorPanel/untitled-code-editor.tsx :: localStorage.removeItem(untitledStorageKey())',
    'scoped',
  ],
  [
    'plugins/code/components/EditorPanel/untitled-code-editor.tsx :: localStorage.setItem(untitledStorageKey())',
    'scoped',
  ],
  ['plugins/keychain/components/use-keychain-panel.tsx :: store.removeItem(record.id)', 'non-web'],
  [
    "plugins/remote/components/RemotePanel/use-remote-panel.tsx :: sessionStorage.setItem('dockflow-terminal-host')",
    'session',
  ],
  [
    'plugins/remote/functions/native-update/capture-migration-snapshot.ts :: storage.getItem(key)',
    'device',
  ],
  [
    'plugins/remote/functions/native-update/clear-update-rollback.ts :: storage.removeItem(ROLLBACK_RECORD_KEY)',
    'device',
  ],
  ['plugins/remote/functions/native-update/install-seed.ts :: storage.getItem(SEED_KEY)', 'device'],
  ['plugins/remote/functions/native-update/install-seed.ts :: storage.setItem(SEED_KEY)', 'device'],
  [
    'plugins/remote/functions/native-update/mark-rollback-offered.ts :: storage.setItem(ROLLBACK_RECORD_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/native-update/read-update-rollback.ts :: storage.getItem(ROLLBACK_RECORD_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/native-update/record-update-rollback.ts :: storage.setItem(ROLLBACK_RECORD_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/native-update/restore-migration-snapshot.ts :: storage.setItem(key)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/load-remote-server-registry.ts :: storage.getItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  // First-run seed persistence: the registry defines the server
  // scope itself, so it exists before any account (device).
  [
    'plugins/remote/functions/remote-servers/load-remote-server-registry.ts :: storage.setItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/remote-server-store.ts :: storage.getItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  // Same first-run seed persistence in the store's own loader.
  [
    'plugins/remote/functions/remote-servers/remote-server-store.ts :: storage.setItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/remote-server-store.ts :: storage.setItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/save-remote-server-registry.ts :: storage.setItem(REMOTE_SERVER_REGISTRY_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/ssh-login/known-host-keys-save.ts :: storage.setItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/ssh-login/known-host-keys.ts :: storage.getItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/ssh-login/known-host-keys.ts :: storage.setItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  [
    'plugins/remote/functions/remote-servers/ssh-login/load-known-host-keys.ts :: storage.getItem(KNOWN_HOST_KEYS_KEY)',
    'device',
  ],
  [
    'plugins/terminal/components/TerminalPanel.tsx :: localStorage.getItem(commandHistoryStorageKey(userId))',
    'scoped',
  ],
  [
    'plugins/terminal/components/TerminalPanel.tsx :: localStorage.getItem(commandHistoryStorageKey(userIdRef.current))',
    'scoped',
  ],
  [
    'plugins/terminal/components/TerminalPanel.tsx :: localStorage.getItem(scrollbackKey)',
    'scoped',
  ],
  [
    'plugins/terminal/components/TerminalPanel.tsx :: localStorage.setItem(commandHistoryStorageKey(userIdRef.current))',
    'scoped',
  ],
  [
    'plugins/terminal/components/TerminalPanel.tsx :: localStorage.setItem(scrollbackKey)',
    'scoped',
  ],
  [
    "plugins/terminal/components/TerminalPanel.tsx :: sessionStorage.getItem('dockflow-terminal-host')",
    'session',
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
  // The gate follows the strangler extraction: shell code in
  // packages/lib and the diagram/terminal/keychain/document/forge/pcb/sheet/vector/remote/agent/code plugins are audited under their real
  // paths, client files keep their client-relative keys.
  const contents = new Map<string, string>();
  for (const [root, prefix] of [
    [CLIENT_SRC, ''],
    [LIB_SRC, 'packages/lib/src/'],
    [PLUGIN_DIAGRAM, 'plugins/diagram/'],
    [PLUGIN_TERMINAL, 'plugins/terminal/'],
    [PLUGIN_KEYCHAIN, 'plugins/keychain/'],
    [PLUGIN_DOCUMENT, 'plugins/document/'],
    [PLUGIN_FORGE, 'plugins/forge/'],
    [PLUGIN_PCB, 'plugins/pcb/'],
    [PLUGIN_SHEET, 'plugins/sheet/'],
    [PLUGIN_VECTOR, 'plugins/vector/'],
    [PLUGIN_REMOTE, 'plugins/remote/'],
    [PLUGIN_AGENT, 'plugins/agent/'],
    [PLUGIN_CODE, 'plugins/code/'],
  ] as const) {
    for (const file of sourceFiles(root)) {
      contents.set(prefix + relative(root, file), readFileSync(file, 'utf8'));
    }
  }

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
