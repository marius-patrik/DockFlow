import { describe, expect, test } from 'bun:test';
import { jsonObjectInput } from '../../../packages/server/src/bounded-json';
import { readValidatedPayload } from '../../../packages/server/src/db/read-validated-payload';
import { documentPlaintext } from '../../../packages/server/src/document-plaintext';
import { syncMusicPlaylistItems } from '../../../packages/server/src/music/sync-music-playlist-items';
import { sheetCellText } from '../../../packages/server/src/sheet-cell-text';
import { syncVideoPlaylistItems } from '../../../packages/server/src/video/sync-video-playlist-items';

/**
 * database.md §3 (PLAN row 11, issue #224): JSONB payloads are
 * zod-validated on read with migrate-on-read for old versions, and
 * MCP/API-queryable fields are promoted out of JSONB — document
 * plaintext and sheet cells into `search_chunks`, playlist membership
 * into join rows. The live-Postgres JSONB half (`->>`, `@>`,
 * single-encoding) runs in .dev/scripts/db-wiring-smoke.ts.
 */

const settingsSchema = jsonObjectInput.refine(
  (value) => typeof value.theme === 'string' && typeof value.density === 'number',
  'theme: string and density: number required',
);

describe('readValidatedPayload', () => {
  test('current-version payload reads back validated', () => {
    expect(
      readValidatedPayload('user_settings', 1, { theme: 'dark', density: 2 }, settingsSchema),
    ).toEqual({ theme: 'dark', density: 2 });
  });

  test('corrupt payload fails closed naming table, version and path', () => {
    expect(() =>
      readValidatedPayload('user_settings', 1, { theme: 'dark', density: 'wide' }, settingsSchema),
    ).toThrow('user_settings payload schema_version 1');
    expect(() =>
      readValidatedPayload('user_settings', 1, { theme: 'dark', density: 'wide' }, settingsSchema),
    ).toThrow('density');
  });

  test('double-encoded payload (JSON string) is refused, not treated as empty', () => {
    expect(() =>
      readValidatedPayload(
        'layouts',
        1,
        JSON.stringify({ theme: 'dark', density: 2 }),
        settingsSchema,
      ),
    ).toThrow('read validation');
  });

  test('old version migrates forward step by step, then validates', () => {
    const migrated = readValidatedPayload(
      'user_settings',
      1,
      { theme: 'dark' },
      settingsSchema,
      { 1: (payload) => ({ ...(payload as object), density: 1 }) },
      2,
    );
    expect(migrated).toEqual({ theme: 'dark', density: 1 });
  });

  test('missing migrator step and newer-build payloads are refused', () => {
    expect(() =>
      readValidatedPayload('user_settings', 1, { theme: 'dark' }, settingsSchema, {}, 2),
    ).toThrow('no migrate-on-read step from version 1 to 2');
    expect(() =>
      readValidatedPayload('user_settings', 3, { theme: 'dark', density: 2 }, settingsSchema),
    ).toThrow('newer build');
  });
});

describe('documentPlaintext', () => {
  test('tiptap JSON flattens to line-separated plaintext', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'Quarterly plan' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Ship ' },
            { type: 'text', text: 'the projection' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cells' }] }],
            },
          ],
        },
      ],
    };
    expect(documentPlaintext({ content: doc, sourceText: null })).toBe(
      'Quarterly plan\nShip the projection\ncells',
    );
  });

  test('source text wins in source modes; empty state projects empty', () => {
    expect(documentPlaintext({ content: null, sourceText: '# Notes\nbody' })).toBe('# Notes\nbody');
    expect(documentPlaintext({ content: null, sourceText: null })).toBe('');
  });
});

describe('sheetCellText', () => {
  test('cells flatten to Sheet!A1 lines in sheet/row/column order', () => {
    const workbook = {
      sheetOrder: ['s1'],
      sheets: {
        s1: {
          name: 'Budget',
          cellData: {
            '1': { '0': { v: 42, f: '=SUM(A1:A1)' } },
            '0': { '1': { v: 'total' }, '0': { v: 'rent' }, '2': { v: null } },
          },
        },
      },
    };
    expect(sheetCellText(workbook as never)).toBe(
      'Budget!A1: rent\nBudget!B1: total\nBudget!A2: 42 (=SUM(A1:A1))',
    );
  });
});

function fakePlaylistDb(existingIds: number[]) {
  const calls: Array<{ op: string; rows?: unknown }> = [];
  const db = {
    select: () => ({
      from: () => ({
        where: async () => existingIds.map((id) => ({ id })),
      }),
    }),
    delete: () => ({
      where: async () => {
        calls.push({ op: 'delete' });
      },
    }),
    insert: () => ({
      values: async (rows: unknown) => {
        calls.push({ op: 'insert', rows });
      },
    }),
  };
  return { db: db as never, calls };
}

describe('playlist membership promotion', () => {
  test('music: dedupes, drops missing tracks, fractional order keys', async () => {
    const { db, calls } = fakePlaylistDb([7, 9]);
    const count = await syncMusicPlaylistItems(db, 3, [7, 7, 404, 9]);
    expect(count).toBe(2);
    expect(calls).toEqual([
      { op: 'delete' },
      {
        op: 'insert',
        rows: [
          { playlistId: 3, trackId: 7, orderKey: 'c' },
          { playlistId: 3, trackId: 9, orderKey: 'o' },
        ],
      },
    ]);
  });

  test('video: corrupt stored ids clear the projection instead of throwing', async () => {
    const { db, calls } = fakePlaylistDb([1]);
    expect(await syncVideoPlaylistItems(db, 5, 'not-an-array')).toBe(0);
    expect(calls).toEqual([{ op: 'delete' }]);
  });

  test('video: valid ids project in order', async () => {
    const { db, calls } = fakePlaylistDb([2, 4]);
    expect(await syncVideoPlaylistItems(db, 5, [4, 2])).toBe(2);
    expect(calls[1]).toEqual({
      op: 'insert',
      rows: [
        { playlistId: 5, itemId: 4, orderKey: 'c' },
        { playlistId: 5, itemId: 2, orderKey: 'o' },
      ],
    });
  });
});
