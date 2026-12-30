import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { setCurrentAccount } from '@/lib/account-epoch';
import { buildBackupExport } from '@/lib/backup/build-backup-export';
import { verifyBackupRestore } from '@/lib/backup/verify-backup-restore';
import { appendVersion } from '@/lib/version-history/append-version';
import { parseVersions } from '@/lib/version-history/parse-versions';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('version history ring (§12)', () => {
  test('appends newest-first, dedupes identical payloads, caps at 20', () => {
    const entry = (label: string, payload: unknown) => ({
      at: '2026-12-29T00:00:00.000Z',
      label,
      payload,
    });
    let entries = appendVersion([], entry('v1', { a: 1 }));
    entries = appendVersion(entries, entry('v1 again', { a: 1 }));
    expect(entries).toHaveLength(1);
    entries = appendVersion(entries, entry('v2', { a: 2 }));
    expect(entries.map((item) => item.label)).toEqual(['v2', 'v1']);
    for (let index = 0; index < 30; index += 1) {
      entries = appendVersion(entries, entry(`v${index}`, { a: index + 10 }));
    }
    expect(entries).toHaveLength(20);
    expect(entries[0]?.label).toBe('v29');
  });

  test('refuses oversized payloads and parses defensively', () => {
    const huge = 'x'.repeat(600_000);
    expect(
      appendVersion([], { at: '2026-12-29T00:00:00.000Z', label: 'huge', payload: { huge } }),
    ).toEqual([]);
    expect(parseVersions('not json')).toEqual([]);
    expect(
      parseVersions(
        JSON.stringify([{ at: '2026-12-29T00:00:00.000Z', label: 'ok', payload: {} }, { junk: 1 }]),
      ),
    ).toHaveLength(1);
  });

  test('document, diagram and profile surfaces record and restore versions', () => {
    expect(read('packages/client/src/panels/document-save.ts')).toContain(
      "recordVersion('document'",
    );
    expect(read('packages/client/src/panels/DocumentPanel.tsx')).toContain('VersionHistoryDialog');
    expect(read('packages/client/src/panels/FlowPanel/part-01.tsx')).toContain(
      "recordVersion('diagram'",
    );
    expect(read('packages/client/src/components/flow/use-flow-contributions.ts')).toContain(
      'mermaid.version-history',
    );
    expect(read('packages/client/src/components/profile-patch-undo.ts')).toContain(
      "recordVersion('profile'",
    );
    expect(read('packages/client/src/components/ProfileStackEditor/part-02.tsx')).toContain(
      'VersionHistoryDialog',
    );
    expect(read('packages/client/src/lib/version-history/version-history-store.ts')).toContain(
      'accountMirrorKey',
    );
  });
});

describe('chat trash (§12)', () => {
  test('delete soft-deletes, trash purges by retention, restore and delete-forever exist', () => {
    const procedures = read('packages/server/src/agent/conversation-procedures.ts');
    expect(procedures).toContain('deletedAt: new Date()');
    expect(procedures).toContain('trashRetentionDaysForUser');
    expect(procedures).toContain('restore: protectedProcedure');
    expect(procedures).toContain('deleteForever: protectedProcedure');
    expect(read('packages/client/src/db/tables/conversations.ts')).toContain('deletedAt');
    expect(read('packages/server/src/db/migrations/0005_conversation_trash.sql')).toContain(
      'deleted_at',
    );
    expect(read('packages/client/src/components/agent/conversation-sidebar.tsx')).toContain(
      'trashedConversations',
    );
    expect(read('packages/client/src/panels/AgentPanel.tsx')).toContain('conversationTrashed');
  });
});

describe('workspace backup (§12)', () => {
  test('export carries the server section; verify surfaces it for restore', () => {
    setCurrentAccount('alice');
    try {
      const backup = buildBackupExport(
        [
          ['dockflow-settings:alice', '{"a":1}'],
          ['dockflow-settings', '{"a":0}'],
          ['dockflow-settings:bob', '{"a":2}'],
          ['dockflow-token', 'secret'],
        ],
        new Date('2026-12-29T00:00:00Z'),
        { settings: { a: 1 }, diagrams: [{ name: 'd', code: 'x' }] },
      );
      expect(backup.excludedSecretKeys).toBe(1);
      expect(Object.keys(backup.entries)).toEqual(['dockflow-settings:alice']);
      const verified = verifyBackupRestore(JSON.stringify(backup));
      expect(verified.ok).toBe(true);
      if (verified.ok) {
        expect(verified.server?.diagrams).toHaveLength(1);
        expect(verified.entries).toEqual([['dockflow-settings:alice', '{"a":1}']]);
      }
    } finally {
      setCurrentAccount(null);
    }
  });

  test('server export is owner-scoped and excludes credential tables', () => {
    const server = read('packages/server/src/backup.ts');
    expect(server).toContain('exportWorkspace: protectedProcedure');
    expect(server).toContain('importWorkspace: protectedProcedure');
    expect(server.match(/dbConnections|sshHosts/g) ?? []).toEqual([]);
    expect(read('packages/client/src/components/HelpCenterDialog.tsx')).toContain(
      'backup.exportWorkspace',
    );
    expect(read('packages/client/src/components/HelpCenterDialog.tsx')).toContain(
      'backup.importWorkspace',
    );
  });
});

describe('account mirror scoping (§12)', () => {
  test('content mirrors are account-scoped; UI prefs stay global', () => {
    for (const path of [
      'packages/client/src/components/flow/diagram-storage.ts',
      'packages/client/src/components/slide/load-local-slide-deck.ts',
      'packages/client/src/components/slide/persist-slide-deck.ts',
      'packages/client/src/panels/SheetPanel/use-sheet-panel.tsx',
      'packages/client/src/panels/illustrator-state.ts',
      'packages/client/src/panels/BlenderPanel.tsx',
      'packages/client/src/lib/settings-history/settings-history-store.ts',
    ]) {
      expect(read(path)).toContain('ScopedMirror');
    }
    expect(read('packages/client/src/lib/account-mirror/read-scoped-mirror.ts')).toContain(
      'accountMirrorKey',
    );
  });
});
