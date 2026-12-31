// biome-ignore-all lint/style/useNamingConvention: SQL column and env var names are the fixture
import { describe, expect, test } from 'bun:test';
import type { BlobStore } from '../../../packages/server/src/blob-store';

import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { sha256Hex } from '../../../packages/server/src/sha256-hex';
import {
  exportArtefactMaxBytes,
  exportArtefactsFromAudit,
} from '../../../packages/server/src/workspace-export-artefacts';
import {
  collectExportObjects,
  exportObjectCaps,
  exportObjectPrefix,
} from '../../../packages/server/src/workspace-export-objects';

/**
 * Export artefact object bytes (database.md §2/§9): manifest
 * entries embed base64 bytes under per-object/total caps with named
 * omissions, artefact discovery reads only audit-tied shas, and the
 * download surface stays MCP-gated. Real-Postgres execution of the
 * export job runs in `.dev/scripts/db-wiring-smoke.ts`.
 */

function fakeStore(objects: Map<string, Uint8Array>): BlobStore {
  return {
    put: async () => {
      throw new Error('not used');
    },
    putFile: async () => {
      throw new Error('not used');
    },
    get: async (sha256) => {
      const bytes = objects.get(sha256);
      if (!bytes) throw new Error('missing');
      return bytes;
    },
    head: async (sha256) => {
      const bytes = objects.get(sha256);
      return bytes
        ? {
            sha256,
            sizeBytes: bytes.byteLength,
            storageKey: `${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`,
          }
        : null;
    },
    delete: async () => false,
  };
}

function manifestRow(bytes: Uint8Array, contentType = 'text/plain') {
  const sha256 = sha256Hex(bytes);
  return {
    sha256,
    size_bytes: bytes.byteLength,
    content_type: contentType,
    storage_key: `${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`,
    object_prefix: `${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/`,
  };
}

describe('export object bytes', () => {
  test('embeds referenced bytes base64 with prefix, counts included', async () => {
    const bytes = new TextEncoder().encode('hello artefact');
    const row = manifestRow(bytes);
    const summary = await collectExportObjects(fakeStore(new Map([[row.sha256, bytes]])), [row]);
    expect(summary.included).toBe(1);
    expect(summary.omitted).toBe(0);
    expect(summary.includedBytes).toBe(bytes.byteLength);
    expect(summary.objects[0]?.objectPrefix).toBe(row.object_prefix);
    expect(Buffer.from(summary.objects[0]?.dataBase64 ?? '', 'base64').toString()).toBe(
      'hello artefact',
    );
    expect(summary.objects[0]?.omittedReason).toBeNull();
  });

  test('names too-large, total-cap and missing omissions instead of dropping', async () => {
    const small = new TextEncoder().encode('abcd');
    const second = new TextEncoder().encode('efgh');
    const large = new TextEncoder().encode('x'.repeat(64));
    const missing = new TextEncoder().encode('g');
    const rows = [
      manifestRow(small),
      manifestRow(second),
      manifestRow(large),
      manifestRow(missing),
    ];
    const store = fakeStore(
      new Map([
        [rows[0]?.sha256 ?? '', small],
        [rows[1]?.sha256 ?? '', second],
        [rows[2]?.sha256 ?? '', large],
      ]),
    );
    const summary = await collectExportObjects(store, rows, {
      perObjectMaxBytes: 16,
      totalMaxBytes: 6,
    });
    expect(summary.objects.map((object) => object.omittedReason)).toEqual([
      null,
      'total-cap',
      'too-large',
      'missing',
    ]);
    expect(summary.included).toBe(1);
    expect(summary.omitted).toBe(3);
  });

  test('size-omitted objects presign on object storage, missing never does', async () => {
    const large = new TextEncoder().encode('x'.repeat(64));
    const missing = new TextEncoder().encode('gone');
    const rows = [manifestRow(large), manifestRow(missing)];
    const store: BlobStore = {
      ...fakeStore(new Map([[rows[0]?.sha256 ?? '', large]])),
      presignGet: async (sha256) => ({
        url: `https://bucket.example/${sha256}?X-Amz-Signature=abc`,
        expiresAt: '2026-12-30T06:00:00.000Z',
      }),
    };
    const summary = await collectExportObjects(store, rows, {
      perObjectMaxBytes: 16,
      totalMaxBytes: 1024,
    });
    expect(summary.presigned).toBe(1);
    expect(summary.objects[0]?.presignedUrl).toContain(rows[0]?.sha256 ?? '');
    expect(summary.objects[0]?.presignedExpiresAt).toBe('2026-12-30T06:00:00.000Z');
    expect(summary.objects[1]?.omittedReason).toBe('missing');
    expect(summary.objects[1]?.presignedUrl).toBeNull();
  });

  test('catalogue/store size disagreement throws', async () => {
    const bytes = new TextEncoder().encode('real');
    const row = { ...manifestRow(bytes), size_bytes: 99 };
    await expect(
      collectExportObjects(fakeStore(new Map([[row.sha256, bytes]])), [row]),
    ).rejects.toThrow('catalogue size 99');
  });

  test('caps come from env with default fallback, zero disables embedding', async () => {
    expect(exportObjectCaps({})).toEqual({
      perObjectMaxBytes: 4 * 1024 * 1024,
      totalMaxBytes: 8 * 1024 * 1024,
    });
    expect(
      exportObjectCaps({
        DOCKFLOW_EXPORT_OBJECT_MAX_BYTES: '10',
        DOCKFLOW_EXPORT_OBJECTS_TOTAL_MAX_BYTES: 'bogus',
      }),
    ).toEqual({ perObjectMaxBytes: 10, totalMaxBytes: 8 * 1024 * 1024 });
    const bytes = new TextEncoder().encode('data');
    const row = manifestRow(bytes);
    const summary = await collectExportObjects(fakeStore(new Map([[row.sha256, bytes]])), [row], {
      perObjectMaxBytes: 0,
      totalMaxBytes: 0,
    });
    expect(summary.objects[0]?.omittedReason).toBe('too-large');
    expect(exportArtefactMaxBytes({ DOCKFLOW_EXPORT_ARTEFACT_MAX_BYTES: '123' })).toBe(123);
    expect(exportArtefactMaxBytes({ DOCKFLOW_EXPORT_ARTEFACT_MAX_BYTES: '-1' })).toBe(
      16 * 1024 * 1024,
    );
  });

  test('prefix derives from the storage key fan-out', () => {
    expect(exportObjectPrefix(`ab/cd/${'e'.repeat(64)}`)).toBe('ab/cd/');
    expect(exportObjectPrefix('flat')).toBe('');
  });
});

describe('export artefact discovery', () => {
  test('lists only audit-tied artefact shas, deduped, sync exports excluded', () => {
    const sha = 'a'.repeat(64);
    const artefacts = exportArtefactsFromAudit([
      {
        metadata: {
          blobSha: sha,
          sizeBytes: 42,
          jobId: 7,
          truncated: true,
          objectsIncluded: 2,
          objectsOmitted: 1,
        },
        createdAt: new Date('2026-12-30T00:00:00Z'),
      },
      { metadata: { tables: 26, truncated: false }, createdAt: new Date() },
      { metadata: { blobSha: sha, sizeBytes: 42 }, createdAt: new Date() },
      { metadata: { blobSha: 'not-a-sha' }, createdAt: new Date() },
    ]);
    expect(artefacts).toHaveLength(1);
    expect(artefacts[0]).toMatchObject({
      sha256: sha,
      sizeBytes: 42,
      jobId: 7,
      truncated: true,
      objectsIncluded: 2,
      objectsOmitted: 1,
    });
  });

  test('artefact list and download stay MCP-gated', () => {
    expect(classifyTool('workspaces.exportArtefacts', 'query')).toBe('gated');
    expect(classifyTool('workspaces.exportArtefactDownload', 'mutation')).toBe('gated');
  });
});
