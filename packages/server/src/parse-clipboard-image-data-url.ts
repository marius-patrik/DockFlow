import { MAX_IMAGE_DATA_URL } from '@dockflow/lib/clipboard/clipboard-limits';

/**
 * Parse a clipboard image data URL into bytes for blob storage
 * (database.md §9: no bytes in Postgres). Strict on purpose — only
 * `data:image/<subtype>;base64,<payload>` with canonical base64
 * decodes; anything else returns null and the caller keeps the
 * legacy column value rather than losing the user's copy. The
 * decoded size is capped at the same bound the input schema puts on
 * the data URL itself, so a crafted payload cannot expand past it.
 */

const DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

export function parseClipboardImageDataUrl(
  value: string,
): { contentType: string; bytes: Buffer } | null {
  const match = DATA_URL.exec(value.trim());
  if (!match) return null;
  const [, contentType, payload] = match;
  if (!contentType || !payload || payload.length % 4 !== 0) return null;
  const bytes = Buffer.from(payload, 'base64');
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_DATA_URL) return null;
  // Canonical re-encode check: Buffer.from silently skips invalid
  // characters, so a payload that does not round-trip is not the
  // bytes the client copied.
  if (bytes.toString('base64') !== payload) return null;
  return { contentType, bytes };
}
