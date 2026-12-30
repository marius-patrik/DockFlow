import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  MEDIA_ASSET_BACKFILL_SQL,
  MEDIA_ASSET_SQL,
} from '../../../packages/server/src/db/media-asset-sql';
import { NAMESPACE_TABLES, namespaceSql } from '../../../packages/server/src/db/namespace-sql';
import {
  isOrderKey,
  orderKeyBetween,
  orderKeysForCount,
} from '../../../packages/server/src/db/order-key';
import { PLAYLIST_ORDER_CONTRACT_SQL } from '../../../packages/server/src/db/playlist-order-contract-sql';
import { DEFAULT_RLS_ROLE_NAMES } from '../../../packages/server/src/db/rls-enforcement-sql';
import { RLS_HELPERS_SQL } from '../../../packages/server/src/db/rls-helpers';
import { TENANT_RLS_SQL } from '../../../packages/server/src/db/tenant-rls-sql';
import { hlsProducer } from '../../../packages/server/src/jobs/hls-producer';
import { planPlaylistMove } from '../../../packages/server/src/playlist-order/plan-playlist-move';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * DB rows 14–16 (database.md §1): Postgres namespaces as privilege
 * boundaries (migration 0064), fractional playlist order keys
 * (0065), unified media_assets + derivatives node FK + HLS
 * producer (0066). Unique live sibling names landed in 0051.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

function readMigration(tag: string): string {
  return readFileSync(path.join(root, 'packages/server/src/db/migrations', `${tag}.sql`), 'utf8');
}

/** SQL parsed into whitespace-normalised statements (comments and
 * statement-breakpoint markers dropped). */
function sqlStatements(sql: string): string[] {
  return sql
    .replace(/^--.*$/gm, '')
    .replaceAll('--> statement-breakpoint', '')
    .split(';')
    .map((statement) => statement.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

/** True when `sequence` appears in `statements` contiguously, in
 * order — the parsed form of a verbatim embedded SQL block. */
function containsStatementSequence(statements: string[], sequence: string[]): boolean {
  return statements.some((_, start) =>
    sequence.every((statement, offset) => statements[start + offset] === statement),
  );
}

/** Leading `-- ...` header comment lines of a migration, parsed. */
function headerComments(sql: string): string[] {
  return sql
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('--'));
}

function schemaTables(): { table: string; namespace: string }[] {
  const found: { table: string; namespace: string }[] = [];
  const files = [
    ...readdirSync(path.join(root, 'packages/server/src/db'))
      .filter((f) => f.endsWith('-schema.ts'))
      .map((f) => path.join(root, 'packages/server/src/db', f)),
    ...readdirSync(path.join(root, 'packages/server/src/db/tables'))
      .filter((f) => f.endsWith('.ts'))
      .map((f) => path.join(root, 'packages/server/src/db/tables', f)),
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const fileTables: { table: string; namespace: string }[] = [];
    for (const m of src.matchAll(/(app|auth|system)Schema\s*\.\s*table\(\s*'([a-z0-9_]+)'/g)) {
      fileTables.push({ namespace: m[1] as string, table: m[2] as string });
    }
    found.push(...fileTables);
    // Every table factory call in the file is a namespace-schema
    // table, exactly the classified set: a bare pgTable(...) call
    // would appear here as an extra, unclassified entry.
    const tableCalls = tsStructure(src).calls.filter((call) =>
      /^(?:app|auth|system)Schema\.table\(|^pgTable\(/.test(call),
    );
    expect(tableCalls, file).toEqual(
      fileTables.map((entry) => `${entry.namespace}Schema.table('${entry.table}')`).sort(),
    );
  }
  return found.sort((a, b) => a.table.localeCompare(b.table));
}

describe('namespaces (row 14)', () => {
  test('every schema table is classified in the namespace registry', () => {
    const registry = [...NAMESPACE_TABLES].sort((a, b) => a.table.localeCompare(b.table));
    expect(schemaTables()).toEqual(registry);
    expect(registry.filter((t) => t.namespace === 'auth').map((t) => t.table)).toContain('user');
    expect(registry.filter((t) => t.namespace === 'system').map((t) => t.table)).toContain(
      'audit_events',
    );
  });

  test('migration 0064 is verbatim namespaceSql with contract marker', () => {
    const migration = readMigration('0064_postgres-namespaces');
    expect(headerComments(migration)).toContain(
      '-- contract: Postgres namespaces app/auth/system (database.md §1).',
    );
    // Registry gains (documents/sheets/sheet_tabs/sheet_cells in
    // 0071) ship as a forward migration carrying the current
    // namespaceSql verbatim; 0064 itself is applied history and
    // never edited.
    expect(
      containsStatementSequence(
        sqlStatements(readMigration('0071_node-subtypes-polymorphic')),
        sqlStatements(namespaceSql(DEFAULT_RLS_ROLE_NAMES)),
      ),
    ).toBe(true);
    const statements = sqlStatements(migration);
    expect(statements).toContain('revoke all on schema auth from public');
    expect(containsStatementSequence(statements, sqlStatements(RLS_HELPERS_SQL))).toBe(true);
    expect(statements).toContain(
      `execute 'alter role "dockflow_migrator" set search_path = app, auth, system, public, pg_temp'`,
    );
    expect(statements).toContain(
      `execute 'alter role "dockflow_app" set search_path = app, auth, system, public, pg_temp'`,
    );
  });

  test('sessions pin the namespace search_path', () => {
    const expected: Record<string, string> = {
      'packages/server/src/db/resolve-pool-config.ts':
        '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
      'packages/server/src/db/resolve-direct-client-config.ts':
        '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
      'packages/server/src/db/migrator-url.ts': '-c search_path=app,auth,system,public,pg_temp',
      'packages/server/src/db/migrate.ts':
        '-c search_path=app,auth,system,public,pg_temp -c lock_timeout=5000 -c row_security=off',
    };
    for (const [file, options] of Object.entries(expected)) {
      const literals = tsStructure(readFileSync(path.join(root, file), 'utf8')).stringLiterals;
      expect(
        literals.filter((literal) => literal.includes('search_path=')),
        file,
      ).toEqual([options]);
    }
  });
});

describe('fractional order keys (row 15)', () => {
  test('midpoint keys stay strictly between neighbours under repeated inserts', () => {
    expect(orderKeyBetween(null, null)).toBe('i');
    let before: string | null = null;
    for (let i = 0; i < 100; i++) {
      const key = orderKeyBetween(before, null);
      expect(isOrderKey(key)).toBe(true);
      if (before) expect(before < key).toBe(true);
      before = key;
    }
    const low = 'i';
    let high = orderKeyBetween(low, null);
    for (let i = 0; i < 100; i++) {
      const key = orderKeyBetween(low, high);
      expect(low < key && key < high).toBe(true);
      high = key;
    }
    expect(() => orderKeyBetween('r', 'i')).toThrow('out of order');
    expect(() => orderKeyBetween('a0', null)).toThrow('not a valid key');
  });

  test('spread keys are ordered, valid and leave midpoint headroom', () => {
    const keys = orderKeysForCount(10_000);
    expect(keys).toHaveLength(10_000);
    expect(keys.every(isOrderKey)).toBe(true);
    expect(keys.every((key, i) => i === 0 || (keys[i - 1] as string) < key)).toBe(true);
    const mid = orderKeyBetween(keys[5000] as string, keys[5001] as string);
    expect((keys[5000] as string) < mid && mid < (keys[5001] as string)).toBe(true);
    expect(orderKeysForCount(0)).toEqual([]);
  });

  test('planPlaylistMove mints one midpoint and never renumbers siblings', () => {
    const items = orderKeysForCount(4).map((orderKey, i) => ({ id: i + 1, orderKey }));
    const plan = planPlaylistMove(items, 4, 2);
    expect(plan?.orderedIds).toEqual([1, 4, 2, 3]);
    expect((items[0] as { orderKey: string }).orderKey < (plan?.orderKey as string)).toBe(true);
    expect((plan?.orderKey as string) < (items[1] as { orderKey: string }).orderKey).toBe(true);
    expect(planPlaylistMove(items, 2, 3)).toBeNull();
    expect(planPlaylistMove(items, 99, null)).toBeNull();
    expect(planPlaylistMove(items, 1, null)?.orderedIds).toEqual([2, 3, 4, 1]);
  });

  test('migration 0065 backfills keys, swaps PKs and drops position', () => {
    const migration = readMigration('0065_playlist-fractional-order-keys');
    expect(headerComments(migration)).toContain(
      '-- contract: fractional order keys on playlist items (database.md §1).',
    );
    const statements = sqlStatements(migration);
    expect(statements).toContain(
      'ALTER TABLE "music_playlist_items" ADD COLUMN IF NOT EXISTS "order_key" text',
    );
    expect(statements).toContain(
      'ALTER TABLE "video_playlist_items" ADD COLUMN IF NOT EXISTS "order_key" text',
    );
    expect(statements).toContain(
      'ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_pkey" PRIMARY KEY ("playlist_id", "track_id")',
    );
    expect(statements).toContain(
      'ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_pkey" PRIMARY KEY ("playlist_id", "item_id")',
    );
    expect(statements).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "music_playlist_items_playlist_order_key_idx" ON "music_playlist_items" ("playlist_id", "order_key")',
    );
    expect(statements).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "video_playlist_items_playlist_order_key_idx" ON "video_playlist_items" ("playlist_id", "order_key")',
    );
    expect(statements).toContain(
      'ALTER TABLE "music_playlist_items" DROP COLUMN IF EXISTS "position"',
    );
    expect(statements).toContain(
      'ALTER TABLE "video_playlist_items" DROP COLUMN IF EXISTS "position"',
    );
    expect(containsStatementSequence(statements, sqlStatements(PLAYLIST_ORDER_CONTRACT_SQL))).toBe(
      true,
    );
  });
});

describe('media assets (row 16)', () => {
  test('migration 0066 creates media_assets, links, FK and verbatim trigger SQL', () => {
    const statements = sqlStatements(readMigration('0066_media-assets'));
    expect(statements).toContain(
      'CREATE TABLE "media_assets" ( "node_id" uuid PRIMARY KEY NOT NULL, "owner_id" text NOT NULL, "workspace_id" uuid DEFAULT null NOT NULL, "kind" text NOT NULL, "blob_sha" text, "duration_ms" bigint, "codec" text, "container" text, "width" integer, "height" integer, "sample_rate" integer, "channels" integer, "bitrate_kbps" integer, "size_bytes" bigint, "schema_version" integer DEFAULT 1 NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL, "updated_at" timestamp with time zone DEFAULT now() NOT NULL, CONSTRAINT "media_assets_kind" CHECK ("kind" in (\'audio\', \'video\', \'image\')), CONSTRAINT "media_assets_duration_nonneg" CHECK ("duration_ms" is null or "duration_ms" >= 0), CONSTRAINT "media_assets_dimensions_positive" CHECK (("width" is null or "width" > 0) and ("height" is null or "height" > 0)), CONSTRAINT "media_assets_audio_positive" CHECK (("sample_rate" is null or "sample_rate" > 0) and ("channels" is null or "channels" > 0) and ("bitrate_kbps" is null or "bitrate_kbps" > 0)), CONSTRAINT "media_assets_size_nonneg" CHECK ("size_bytes" is null or "size_bytes" >= 0), CONSTRAINT "media_assets_schema_version_positive" CHECK ("schema_version" >= 1) )',
    );
    expect(statements).toContain(
      'ALTER TABLE "music_tracks" ADD COLUMN IF NOT EXISTS "media_asset_node_id" uuid',
    );
    expect(statements).toContain(
      'ALTER TABLE "video_library_items" ADD COLUMN IF NOT EXISTS "media_asset_node_id" uuid',
    );
    expect(statements).toContain(
      'DO $$ BEGIN ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action',
    );
    expect(containsStatementSequence(statements, sqlStatements(MEDIA_ASSET_SQL))).toBe(true);
    expect(containsStatementSequence(statements, sqlStatements(MEDIA_ASSET_BACKFILL_SQL))).toBe(
      true,
    );
    expect(containsStatementSequence(statements, sqlStatements(TENANT_RLS_SQL))).toBe(true);
  });

  test('journal registers 0064–0071 in order', () => {
    const journal = JSON.parse(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: { tag: string }[] };
    const tags = journal.entries.map((e) => e.tag);
    const start = tags.indexOf('0064_postgres-namespaces');
    expect(tags.slice(start, start + 8)).toEqual([
      '0064_postgres-namespaces',
      '0065_playlist-fractional-order-keys',
      '0066_media-assets',
      '0067_node-comments-tags',
      '0068_settings-layouts-named-rows',
      '0069_oauth-grants-workspace-unique',
      '0070_nodes-workspace-composite-unique',
      '0071_node-subtypes-polymorphic',
    ]);
  });

  test('hls recipe v1 produces a playlist blob with segment blobs', async () => {
    const fixture = spawnSync(
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=320x180:rate=15:duration=1',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        '-movflags',
        '+frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1',
      ],
      { maxBuffer: 32 * 1024 * 1024 },
    );
    expect(fixture.status).toBe(0);
    const produced = await hlsProducer.produce({
      sourceBytes: new Uint8Array(fixture.stdout),
      sourceSha: 'c'.repeat(64),
      recipeVersion: 1,
    });
    expect(produced.contentType).toBe('application/vnd.apple.mpegurl');
    const text = new TextDecoder().decode(produced.bytes);
    expect(text).toContain('#EXTM3U');
    expect(produced.extraBlobs?.length).toBeGreaterThan(0);
    const segments = produced.metadata?.segments;
    expect(Array.isArray(segments) ? segments.length : -1).toBe(produced.extraBlobs!.length);
    await expect(
      hlsProducer.produce({
        sourceBytes: new Uint8Array(fixture.stdout),
        sourceSha: 'c'.repeat(64),
        recipeVersion: 2,
      }),
    ).rejects.toThrow('recipe v2 is not implemented');
  });
});
