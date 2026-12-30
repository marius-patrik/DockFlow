import type { clipboardItems } from '@dockflow/client/db/schema';
import { clipboardBlobStore } from './clipboard-blob-store';

export type ClipboardRow = typeof clipboardItems.$inferSelect & {
  imageContentType?: string | null;
  imageSizeBytes?: number | null;
};

/**
 * Wire shape for one clipboard row: blob images are rebuilt
 * into a data URL on read (database.md §9), so the API shape
 * is unchanged while Postgres carries only the sha reference.
 */
export async function serializeClipboardItem(row: ClipboardRow) {
  let imageDataUrl = row.imageDataUrl;
  if (!imageDataUrl && row.imageBlobSha) {
    const bytes = await clipboardBlobStore().get(row.imageBlobSha);
    imageDataUrl = `data:${row.imageContentType ?? 'image/png'};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  return {
    id: row.id,
    kind: row.kind as 'text' | 'html' | 'image' | 'files',
    text: row.text,
    html: row.html,
    imageDataUrl,
    preview: row.preview,
    source: row.source,
    pinned: row.pinned,
    hash: row.hash,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
