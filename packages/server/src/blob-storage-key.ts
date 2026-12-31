import { isSha256 } from './is-sha256';

/** Store-relative key for a digest: two-level fan-out, then the digest. */
export function blobStorageKey(sha256: string): string {
  if (!isSha256(sha256)) throw new Error(`invalid blob sha256: ${sha256}`);
  return `${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`;
}
