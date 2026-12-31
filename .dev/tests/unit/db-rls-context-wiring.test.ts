import { describe, expect, test } from 'bun:test';
import { closeSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { applyRlsContextToPool } from '../../../packages/server/src/db/apply-rls-context-to-pool';
import { currentRlsContext } from '../../../packages/server/src/db/current-rls-context';
import { runWithRlsContext } from '../../../packages/server/src/db/run-with-rls-context';

/**
 * Every-tenant-writer GUC wiring (database.md §15, rows 9/18/47):
 * verified entry points establish the ambient RLS context and the
 * app/read pools stamp it transaction-locally on every statement
 * and transaction, so all tenant writers — single-statement or
 * transactional, present and future — run under the GUCs. The
 * writer audit below classifies every server file that inserts,
 * updates or deletes a tenant/audit/outbox table by the entry
 * point that establishes its context; a new writer file fails
 * this gate until it is classified. Real-Postgres behaviour:
 * `.dev/scripts/tenant-rls-smoke.ts` (wiring section).
 */

const root = path.join(import.meta.dir, '..', '..', '..');

const TENANT_TABLES = [
  'agentMessages',
  'diagrams',
  'illustratorDocuments',
  'presentations',
  'sheetWorkbooks',
  'blenderScenes',
  'cadDesigns',
  'documentStates',
  'musicPlaylists',
  'videoPlaylists',
  'musicTracks',
  'musicPodcasts',
  'musicPodcastEpisodes',
  'musicStations',
  'musicHistory',
  'musicQueue',
  'musicAcquisitions',
  'videoLibraryItems',
  'videoBookmarks',
  'conversations',
  'dbConnections',
  'sshHosts',
  'layouts',
  'nodes',
  'nodeComments',
  'nodeShares',
  'shareLinks',
  'tags',
  'nodeTags',
  'conversationParticipants',
  'searchChunks',
  'auditEvents',
  'outboxEvents',
  'outboxDeliveries',
  'documents',
  'sheets',
  'sheetTabs',
  'sheetCells',
  'pdfAnnotations',
];

/** Writer file -> entry point that establishes its RLS context. */
const WRITER_AUDIT: Record<string, string> = {
  'agent/allocate-agent-seqs.ts': 'helper: conversation/message procedures',
  'agent/conversation-procedures.ts': 'procedure: protected/host middleware context',
  'agent/ensure-agent-seq.ts': 'helper: conversation/message procedures',
  'agent/message-procedures.ts': 'procedure: protected/host middleware context',
  'agent/touch-conversation.ts': 'helper: message procedures',
  'assistant.ts': 'procedure: protected/host middleware context',
  'backfill-nodes.ts': 'maintenance: per-owner context',
  'backup.ts': 'procedure: protected/host middleware context',
  'blender-scene-store.ts': 'helper: blender procedures',
  'blender/blender-router.ts': 'procedure: protected/host middleware context',
  'cad-collaboration.ts': 'procedure: protected/host middleware context',
  'cad-documents.ts': 'procedure: protected/host middleware context',
  'cad-versioning.ts': 'procedure: protected/host middleware context',
  'cad/part-01.ts': 'procedure: protected/host middleware context',
  'commit-blob-version.ts': 'helper: blobs upload + multipart-complete protected procedures',
  'context-bus/append-context-user-message.ts': 'helper: context-bus send procedure',
  'context-bus/send-procedure.ts': 'procedure: protected/host middleware context',
  'conversation-participants.ts': 'helper: conversation/backup/context-bus procedures',
  'create-drizzle-outbox-store.ts': 'explicit: withSystemActor per claim/deliver/complete',
  'database/connection-procedures.ts': 'procedure: protected/host middleware context',
  'delete-search-chunks.ts': 'helper: search procedure + relay consumer tx',
  'diagrams.ts': 'procedure: protected/host middleware context',
  'document/part-03.ts': 'procedure: protected/host middleware context',
  'git-repo-mirror.ts': 'helper: repos.local host procedure',
  'hosts.ts': 'procedure: protected/host middleware context',
  'illustrator.ts': 'procedure: protected/host middleware context',
  'layouts-router.ts': 'procedure: protected/host middleware context',
  'move-node.ts': 'helper: nodes procedures',
  'music-analysis.ts': 'procedure: protected/host middleware context',
  'music-automation.ts': 'procedure: protected/host middleware context',
  'music-automix.ts': 'procedure: protected/host middleware context',
  'music-creation.ts': 'procedure: protected/host middleware context',
  'music-dynamic-mixes.ts': 'procedure: protected/host middleware context',
  'music-library-health.ts': 'procedure: protected/host middleware context',
  'music-playlist-depth.ts': 'procedure: protected/host middleware context',
  'music-playlist-io.ts': 'procedure: protected/host middleware context',
  'music-podcast.ts': 'procedure: protected/host middleware context',
  'music-privacy.ts': 'procedure: protected/host middleware context',
  'music-radio.ts': 'procedure: protected/host middleware context',
  'music-residency-depth.ts': 'procedure: protected/host middleware context',
  'music-residency.ts': 'procedure: protected/host middleware context',
  'music-social/share-interaction-procedures.ts': 'procedure: protected/host middleware context',
  'music/acquire.ts': 'helper: acquisition procedures',
  'music/history-procedures.ts': 'procedure: protected/host middleware context',
  'music/import-audio-file.ts': 'helper: library/acquisition procedures',
  'music/library-procedures.ts': 'procedure: protected/host middleware context',
  'music/metadata-depth-procedures.ts': 'procedure: protected/host middleware context',
  'music/playlist-procedures.ts': 'procedure: protected/host middleware context',
  'music/queue-procedures.ts': 'procedure: protected/host middleware context',
  'node-comments-tags.ts': 'helper: nodes procedures',
  'node-sharing.ts': 'helper: nodes procedures',
  'node-subtypes.ts': 'helper: document/sheet save procedures; maintenance reconciler',
  'node-trash-purge-kind-source-rows.ts':
    'helper: node-trash retention purge per-owner maintenance',
  'node-trash-purge-node-ids.ts': 'helper: node-trash retention purge per-owner maintenance',
  'node-trash.ts': 'helper: nodes procedures; retention purge per-owner maintenance',
  'nodes-writer.ts': 'helper: document writer procedures',
  'pdf/annotation-procedures.ts': 'procedure: protected/host middleware context',
  'presentations/part-01.ts': 'procedure: protected/host middleware context',
  'register-media-blobs.ts': 'maintenance: per-owner context',
  'remote.ts': 'procedure: protected/host middleware context',
  'remove-node-identity.ts': 'helper: nodes procedures',
  'replace-search-chunks.ts': 'helper: search procedure + relay consumer tx',
  'restore-node.ts': 'helper: nodes procedures',
  'save-document.ts': 'helper: blender procedures',
  'search-projection.ts': 'helper: search procedure + relay consumer tx',
  'sheet.ts': 'procedure: protected/host middleware context',
  'sync-node-identity.ts': 'helper: nodes procedures',
  'trash-node-identity.ts': 'helper: nodes procedures',
  'trash-node.ts': 'helper: nodes procedures',
  'upsert-named-layout.ts': 'helper: backup restore procedure context',
  'video-home.ts': 'procedure: protected/host middleware context',
  'video-library.ts': 'procedure: protected/host middleware context',
  'video-metadata.ts': 'procedure: protected/host middleware context',
  'video-playlist.ts': 'procedure: protected/host middleware context',
  'video-privacy.ts': 'procedure: protected/host middleware context',
  'write-audit-and-outbox.ts': 'explicit: setRlsContext in writer',
};

function serverFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return serverFiles(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });
}

describe('tenant writer audit', () => {
  test('every tenant writer file is classified by its context entry point', () => {
    const pattern = new RegExp(`\\.(insert|update|delete)\\(\\s*(${TENANT_TABLES.join('|')})\\b`);
    const base = path.join(root, 'packages/server/src');
    // Head-filter first: tenant writers import their tables from
    // the server db schema modules (relative ./db/ or ../db/), so
    // only those files need a full read (scan stays fast).
    const importsTenantSchema = (file: string): boolean => {
      const fd = openSync(file, 'r');
      try {
        const buffer = Buffer.alloc(8192);
        const bytes = readSync(fd, buffer, 0, buffer.length, 0);
        return /from '(?:\.\.?\/)+db\//.test(buffer.subarray(0, bytes).toString('utf8'));
      } finally {
        closeSync(fd);
      }
    };
    const found = serverFiles(base)
      .filter(importsTenantSchema)
      .filter((file) => pattern.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(base, file))
      .sort();
    expect(found).toEqual(Object.keys(WRITER_AUDIT).sort());
  }, 60_000);

  test('entry points establish the context; pools stamp it', () => {
    const contextArgs = (source: string): string[] =>
      [...source.matchAll(/runWithRlsContext\(\{ ([^}]+) \}/g)].map((match) => match[1]!);
    const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
    expect(contextArgs(read('packages/server/src/procedure.ts'))).toEqual([
      'userId: session.user.id',
    ]);
    expect(contextArgs(read('packages/server/src/index.ts'))).toEqual([
      'userId: session.user.id',
      'userId: session.user.id',
    ]);
    expect(contextArgs(read('packages/server/src/db-maintenance.ts'))).toEqual([
      'userId: ownerId, systemActor: true',
      'systemActor: true',
      'systemActor: true',
    ]);
    expect(
      [
        ...read('packages/server/src/db/index.ts').matchAll(/applyRlsContextToPool\(([^)]+)\)/g),
      ].map((match) => match[1]),
    ).toEqual(['makePool(connectionString', "makePool(connectionString, 'dockflow-read'"]);
  });
});

describe('ambient RLS context', () => {
  test('validates fail-closed and nests', () => {
    expect(currentRlsContext()).toBeUndefined();
    expect(() => runWithRlsContext({ userId: '  ' }, () => 1)).toThrow('must not be empty');
    expect(() => runWithRlsContext({}, () => 1)).toThrow('system path');
    expect(() => runWithRlsContext({ userId: 'u1', workspaceId: 'nope' }, () => 1)).toThrow('uuid');
    const seen = runWithRlsContext({ userId: ' u1 ' }, () => {
      const outer = currentRlsContext();
      const inner = runWithRlsContext({ systemActor: true }, () => currentRlsContext());
      return { outer, inner, after: currentRlsContext() };
    });
    expect(seen.outer).toEqual({
      userId: 'u1',
      workspaceId: null,
      systemActor: false,
      shareTokenHash: null,
    });
    expect(seen.inner).toEqual({
      userId: null,
      workspaceId: null,
      systemActor: true,
      shareTokenHash: null,
    });
    expect(seen.after).toEqual(seen.outer);
  });
});

interface FakeClient {
  statements: string[];
  released: boolean;
  query: (text: string) => Promise<{ rows: unknown[] }>;
  release: () => void;
}

function fakePool(failOn?: string): {
  pool: Pool;
  clients: FakeClient[];
  poolStatements: string[];
} {
  const clients: FakeClient[] = [];
  const poolStatements: string[] = [];
  const makeClient = (): FakeClient => {
    const client: FakeClient = {
      statements: [],
      released: false,
      query: async (text: string) => {
        client.statements.push(text);
        if (failOn && text.includes(failOn)) throw new Error('statement failed');
        return { rows: [] };
      },
      release: () => {
        client.released = true;
      },
    };
    clients.push(client);
    return client;
  };
  const pool = {
    query: async (text: string) => {
      poolStatements.push(text);
      return { rows: [] };
    },
    connect: async () => makeClient(),
  } as unknown as Pool;
  return { pool: applyRlsContextToPool(pool), clients, poolStatements };
}

describe('pool GUC stamping', () => {
  test('single statement runs in a context-stamped transaction', async () => {
    const { pool, clients, poolStatements } = fakePool();
    await runWithRlsContext({ userId: "u'1" }, () =>
      pool.query('insert into diagrams (name) values ($1)', ['x']),
    );
    expect(poolStatements).toEqual([]);
    expect(clients).toHaveLength(1);
    expect(clients[0]?.statements).toEqual([
      "begin; select set_config('app.user_id', 'u''1', true)",
      'insert into diagrams (name) values ($1)',
      'commit',
    ]);
    expect(clients[0]?.released).toBe(true);
  });

  test('statement error rolls back and rethrows', async () => {
    const { pool, clients } = fakePool('insert into diagrams');
    await expect(
      runWithRlsContext({ userId: 'u1' }, () => pool.query('insert into diagrams default values')),
    ).rejects.toThrow('statement failed');
    expect(clients[0]?.statements.at(-1)).toBe('rollback');
    expect(clients[0]?.released).toBe(true);
  });

  test('no ambient context passes through untouched', async () => {
    const { pool, clients, poolStatements } = fakePool();
    await pool.query('select 1');
    expect(poolStatements).toEqual(['select 1']);
    expect(clients).toHaveLength(0);
  });

  test('transaction begin stamps context once; inner statements ride it', async () => {
    const { pool, clients } = fakePool();
    await runWithRlsContext(
      { userId: 'u1', workspaceId: '123e4567-e89b-42d3-a456-426614174000', systemActor: true },
      async () => {
        const client = (await pool.connect()) as PoolClient;
        await client.query('begin');
        await client.query('update nodes set name = $1', ['n']);
        await client.query('savepoint sp1');
        await client.query('rollback to savepoint sp1');
        await client.query('update nodes set name = $1', ['m']);
        await client.query('commit');
        client.release();
      },
    );
    expect(clients[0]?.statements).toEqual([
      "begin; select set_config('app.user_id', 'u1', true), " +
        "set_config('app.workspace_id', '123e4567-e89b-42d3-a456-426614174000', true), " +
        "set_config('app.system_actor', 'on', true)",
      'update nodes set name = $1',
      'savepoint sp1',
      'rollback to savepoint sp1',
      'update nodes set name = $1',
      'commit',
    ]);
  });

  test('bare statement on a checked-out client is wrapped too', async () => {
    const { pool, clients } = fakePool();
    await runWithRlsContext({ userId: 'u1' }, async () => {
      const client = (await pool.connect()) as PoolClient;
      await client.query('delete from layouts where user_id = $1', ['u1']);
      client.release();
    });
    expect(clients[0]?.statements).toEqual([
      "begin; select set_config('app.user_id', 'u1', true)",
      'delete from layouts where user_id = $1',
      'commit',
    ]);
  });
});
