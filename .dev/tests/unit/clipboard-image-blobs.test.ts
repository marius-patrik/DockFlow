import { describe, expect, test } from 'bun:test';
import {
  MAX_CLIPBOARD_ITEM_CHARS,
  MAX_IMAGE_DATA_URL,
  MAX_TEXT,
} from '../../../packages/lib/src/clipboard/clipboard-limits';
import { clipboardItemInput } from '../../../packages/server/src/clipboard-item-input';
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

describe('clipboard caps are the shared client/server constants', () => {
  const base = { kind: 'text' as const, hash: 'h' };

  test('server schema accepts at the shared caps and refuses past them', () => {
    expect(clipboardItemInput.safeParse({ ...base, text: 'x'.repeat(MAX_TEXT) }).success).toBe(
      true,
    );
    expect(clipboardItemInput.safeParse({ ...base, text: 'x'.repeat(MAX_TEXT + 1) }).success).toBe(
      false,
    );
    expect(
      clipboardItemInput.safeParse({
        ...base,
        kind: 'image',
        imageDataUrl: 'x'.repeat(MAX_IMAGE_DATA_URL),
      }).success,
    ).toBe(true);
    // Each field within its own cap, combined past the shared item cap.
    expect(
      clipboardItemInput.safeParse({
        ...base,
        text: 'x'.repeat(MAX_TEXT),
        html: 'x'.repeat(MAX_TEXT),
        imageDataUrl: 'x'.repeat(MAX_CLIPBOARD_ITEM_CHARS - 2 * MAX_TEXT + 1),
      }).success,
    ).toBe(false);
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
