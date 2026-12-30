import type { BlobStore } from './blob-store';
import { resolveBlobStore } from './s3-blob-store';

let store: BlobStore | undefined;

/** Shared lazily-resolved blob store for clipboard images (§9). */
export function clipboardBlobStore(): BlobStore {
  store ??= resolveBlobStore();
  return store;
}
