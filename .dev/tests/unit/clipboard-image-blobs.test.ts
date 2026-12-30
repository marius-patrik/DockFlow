import { describe, expect, test } from 'bun:test';
import { WORKSPACE_STORAGE_RECONCILE_SQL } from '../../../packages/server/src/db/reconcile-workspace-storage';
import { parseClipboardImageDataUrl } from '../../../packages/server/src/parse-clipboard-image-data-url';

describe('clipboard image data URLs move to blob storage (§9)', () => {
  test('a canonical image data URL decodes to bytes + content type', () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const parsed = parseClipboardImageDataUrl(`data:image/png;base64,${bytes.toString('base64')}`);
    expect(parsed?.contentType).toBe('image/png');
    expect(parsed?.bytes.equals(bytes)).toBe(true);
  });

  test('non-image, non-base64 and non-canonical payloads stay legacy', () => {
    expect(parseClipboardImageDataUrl('data:text/plain;base64,aGk=')).toBeNull();
    expect(parseClipboardImageDataUrl('data:image/png,rawbytes')).toBeNull();
    expect(parseClipboardImageDataUrl('data:image/png;base64,!!!not-base64!!!')).toBeNull();
    expect(parseClipboardImageDataUrl('https://example.invalid/x.png')).toBeNull();
    expect(parseClipboardImageDataUrl('data:image/png;base64,')).toBeNull();
  });
});

describe('workspace storage reconciliation (§9 quota)', () => {
  test('charges file versions + derivatives + doc versions, drifted rows only', () => {
    expect(WORKSPACE_STORAGE_RECONCILE_SQL).toContain('from file_versions fv');
    expect(WORKSPACE_STORAGE_RECONCILE_SQL).toContain('from media_derivatives md');
    expect(WORKSPACE_STORAGE_RECONCILE_SQL).toContain('from doc_versions dv');
    expect(WORKSPACE_STORAGE_RECONCILE_SQL).toContain('is distinct from s.total');
  });
});
