import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { conversations } from '../../../packages/client/src/db/tables/conversations';
import { setCurrentAccount } from '../../../packages/client/src/lib/account-epoch';
import { readScopedMirror } from '../../../packages/client/src/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '../../../packages/client/src/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '../../../packages/client/src/lib/account-mirror/write-scoped-mirror';
import { buildBackupExport } from '../../../packages/client/src/lib/backup/build-backup-export';
import { verifyBackupRestore } from '../../../packages/client/src/lib/backup/verify-backup-restore';
import { resolveTrashRetentionDays } from '../../../packages/client/src/lib/trash-retention/resolve-trash-retention-days';
import { appendVersion } from '../../../packages/client/src/lib/version-history/append-version';
import { parseVersions } from '../../../packages/client/src/lib/version-history/parse-versions';
import {
  loadVersions,
  recordVersion,
} from '../../../packages/client/src/lib/version-history/version-history-store';
import { conversationsRouter } from '../../../packages/server/src/agent/conversation-procedures';
import { backupRouter } from '../../../packages/server/src/backup';
import { trashRetentionDaysForUser } from '../../../packages/server/src/file-trash/trash-retention-days-for-user';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.join(import.meta.dir, '../../..');
const structure = (rel: string) => tsStructure(readFileSync(path.join(root, rel), 'utf8'));

/** In-memory localStorage so mirror/version behaviour runs for real. */
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, String(value)),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
  setCurrentAccount('user-a');
});
afterEach(() => {
  setCurrentAccount(null);
});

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

  test('recorded versions are account-scoped per surface and id', () => {
    recordVersion('document', 'doc-1', 'first', { a: 1 });
    recordVersion('diagram', 'doc-1', 'sketch', { code: 'x' });
    recordVersion('profile', 'active', 'before patch', { theme: 'dark' });
    expect([...store.keys()].sort()).toEqual([
      'dockflow-versions:diagram:doc-1:user-a',
      'dockflow-versions:document:doc-1:user-a',
      'dockflow-versions:profile:active:user-a',
    ]);
    expect(loadVersions('document', 'doc-1').map((entry) => entry.label)).toEqual(['first']);
    setCurrentAccount('user-b');
    expect(loadVersions('document', 'doc-1')).toEqual([]);
    expect(loadVersions('profile', 'active')).toEqual([]);
  });

  test('document, diagram and profile surfaces record and restore versions', () => {
    const recordCalls = (rel: string) =>
      structure(rel).calls.filter((call) => call.startsWith('recordVersion'));
    expect(recordCalls('plugins/document/components/document-save.ts')).toEqual([
      "recordVersion('document')",
    ]);
    expect(recordCalls('plugins/diagram/components/FlowPanel/part-01.tsx')).toEqual([
      "recordVersion('diagram')",
    ]);
    expect(recordCalls('packages/client/src/components/profile-patch-undo.ts')).toEqual([
      "recordVersion('profile')",
    ]);
    const dialogTags = (rel: string) =>
      structure(rel).jsxTags.filter((tag) => tag === 'VersionHistoryDialog');
    expect(dialogTags('plugins/document/components/DocumentPanel.tsx')).toEqual([
      'VersionHistoryDialog',
    ]);
    expect(dialogTags('plugins/diagram/components/FlowPanel/part-01.tsx')).toEqual([
      'VersionHistoryDialog',
    ]);
    expect(dialogTags('packages/client/src/components/ProfileStackEditor/part-02.tsx')).toEqual([
      'VersionHistoryDialog',
    ]);
    expect(
      structure('plugins/diagram/components/flow/use-flow-contributions.ts').stringLiterals.filter(
        (literal) => literal.includes('version-history'),
      ),
    ).toEqual(['mermaid.version-history']);
  });
});

describe('chat trash (§12)', () => {
  test('router exposes delete, trash, restore and delete-forever', () => {
    expect(Object.keys(conversationsRouter._def.record)).toEqual([
      'list',
      'create',
      'rename',
      'branch',
      'setArchived',
      'delete',
      'trash',
      'restore',
      'deleteForever',
      'participants',
      'setMuted',
    ]);
  });

  test('conversations carry deleted_at in schema and migration', () => {
    expect(getTableConfig(conversations).columns.map((column) => column.name)).toEqual([
      'id',
      'uuid_id',
      'user_id',
      'workspace_id',
      'title',
      'model',
      'kind',
      'agent_id',
      'last_seq',
      'last_read_seq',
      'archived_at',
      'deleted_at',
      'created_at',
      'updated_at',
    ]);
    const migration = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0005_conversation_trash.sql'),
      'utf8',
    );
    expect(
      migration
        .split(';')
        .map((statement) => statement.trim().replace(/\s+/g, ' '))
        .filter(Boolean),
    ).toEqual(['ALTER TABLE "conversations" ADD COLUMN "deleted_at" timestamp with time zone']);
  });

  test('retention resolves the setting, clamped, defaulting when unreadable', async () => {
    expect(resolveTrashRetentionDays(undefined)).toBe(30);
    expect(resolveTrashRetentionDays(7)).toBe(7);
    expect(resolveTrashRetentionDays(0)).toBe(1);
    expect(resolveTrashRetentionDays(9999)).toBe(365);
    expect(resolveTrashRetentionDays('junk')).toBe(30);
    // No database configured in unit tests: the account lookup falls
    // back to the default instead of failing the trash query.
    expect(await trashRetentionDaysForUser('user-a')).toBe(30);
  });

  test('agent panel wires trash query, restore, delete-forever and the undo toast', () => {
    const panel = structure('packages/client/src/panels/AgentPanel.tsx');
    expect(
      panel.calls.filter((call) =>
        /conversations\.(trash|restore|deleteForever|delete)\b/.test(call),
      ),
    ).toEqual([
      'client.agent.conversations.delete.mutate',
      'client.agent.conversations.deleteForever.mutate',
      'client.agent.conversations.restore.mutate',
      'client.agent.conversations.trash.query',
      'trpc.agent.conversations.trash.queryFilter',
      'trpc.agent.conversations.trash.queryKey',
    ]);
    expect(
      panel.stringLiterals.filter((literal) => literal.includes('conversationTrashed')),
    ).toEqual(['dataLoss.conversationTrashed']);
    const sidebar = structure('packages/client/src/components/agent/conversation-sidebar.tsx');
    expect(sidebar.calls.filter((call) => call.startsWith('trashedConversations'))).toEqual([
      'trashedConversations.map',
    ]);
    expect(sidebar.stringLiterals.filter((literal) => literal.includes('trashed'))).toEqual([
      'dataLoss.trashedConversations',
    ]);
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
    expect(Object.keys(backupRouter._def.record)).toEqual(['exportWorkspace', 'importWorkspace']);
    // Exact import set: the export reads owner rows from these tables
    // only — credential tables (db connections, SSH hosts) are not
    // imported, so they cannot travel in a backup file.
    expect(structure('packages/server/src/backup.ts').imports).toEqual([
      './conversation-participants:ensureConversationParticipant',
      './db/batched-insert:batchedInsert',
      './db/staged-bulk-insert:stagedBulkInsert',
      './procedure:protectedProcedure',
      './procedure:requireDb',
      './procedure:t',
      '@dockflow/client/db/keychain-schema:keychainItems',
      '@dockflow/client/db/keychain-schema:keychainVaults',
      '@dockflow/client/db/schema-version:CURRENT_PAYLOAD_SCHEMA_VERSION',
      '@dockflow/client/db/schema:agentMessages',
      '@dockflow/client/db/schema:blenderScenes',
      '@dockflow/client/db/schema:cadDesigns',
      '@dockflow/client/db/schema:conversations',
      '@dockflow/client/db/schema:diagrams',
      '@dockflow/client/db/schema:illustratorDocuments',
      '@dockflow/client/db/schema:layouts',
      '@dockflow/client/db/schema:presentations',
      '@dockflow/client/db/schema:sheetWorkbooks',
      '@dockflow/client/db/schema:userSettings',
      'drizzle-orm:eq',
      'drizzle-orm:inArray',
      'drizzle-orm:sql',
      'zod:z',
    ]);
    expect(
      structure('packages/client/src/components/HelpCenterDialog.tsx').calls.filter((call) =>
        call.startsWith('client.backup.'),
      ),
    ).toEqual(['client.backup.exportWorkspace.query', 'client.backup.importWorkspace.mutate']);
  });
});

describe('account mirror scoping (§12)', () => {
  test('mirrors isolate accounts, adopt legacy copies once, remove only their own', () => {
    writeScopedMirror('dockflow-diagram', 'a-value');
    expect([...store.entries()]).toEqual([['dockflow-diagram:user-a', 'a-value']]);
    setCurrentAccount('user-b');
    expect(readScopedMirror('dockflow-diagram')).toBeNull();
    writeScopedMirror('dockflow-diagram', 'b-value');
    setCurrentAccount('user-a');
    expect(readScopedMirror('dockflow-diagram')).toBe('a-value');
    // Pre-scoping legacy copy is adopted into the first account that
    // reads it and removed, so a later account never sees it.
    store.set('dockflow-legacy', 'old-value');
    expect(readScopedMirror('dockflow-legacy')).toBe('old-value');
    expect(store.has('dockflow-legacy')).toBe(false);
    expect(store.get('dockflow-legacy:user-a')).toBe('old-value');
    removeScopedMirror('dockflow-diagram');
    expect(store.has('dockflow-diagram:user-a')).toBe(false);
    expect(store.get('dockflow-diagram:user-b')).toBe('b-value');
  });

  test('content surfaces read and write through the scoped mirror trio', () => {
    const mirrorImports = (rel: string) =>
      structure(rel).imports.filter((entry) => entry.includes('/account-mirror/'));
    const read = '@dockflow/lib/account-mirror/read-scoped-mirror:readScopedMirror';
    const write = '@dockflow/lib/account-mirror/write-scoped-mirror:writeScopedMirror';
    const readClient = '@/lib/account-mirror/read-scoped-mirror:readScopedMirror';
    const writeClient = '@/lib/account-mirror/write-scoped-mirror:writeScopedMirror';
    expect(mirrorImports('plugins/diagram/components/flow/diagram-storage.ts')).toEqual([
      read,
      write,
    ]);
    expect(mirrorImports('packages/client/src/components/slide/load-local-slide-deck.ts')).toEqual([
      readClient,
    ]);
    expect(mirrorImports('packages/client/src/components/slide/persist-slide-deck.ts')).toEqual([
      writeClient,
    expect(mirrorImports('plugins/slide/components/slide/load-local-slide-deck.ts')).toEqual([
      read,
    ]);
    expect(mirrorImports('plugins/slide/components/slide/persist-slide-deck.ts')).toEqual([write]);
    expect(mirrorImports('plugins/sheet/components/SheetPanel/use-sheet-panel.tsx')).toEqual([
      read,
      write,
    ]);
    expect(mirrorImports('packages/client/src/panels/illustrator-state.ts')).toEqual([
      readClient,
      writeClient,
    ]);
    expect(mirrorImports('packages/client/src/panels/BlenderPanel.tsx')).toEqual([writeClient]);
    expect(mirrorImports('plugins/vector/components/illustrator-state.ts')).toEqual([read, write]);
    expect(mirrorImports('plugins/3d/components/BlenderPanel.tsx')).toEqual([write]);
    expect(mirrorImports('packages/lib/src/settings-history/settings-history-store.ts')).toEqual([
      '../account-mirror/read-scoped-mirror:readScopedMirror',
      '../account-mirror/write-scoped-mirror:writeScopedMirror',
    ]);
  });
});
