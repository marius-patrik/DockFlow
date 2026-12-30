import { blobs } from '@dockflow/client/db/schema';
import { eq } from 'drizzle-orm';
import { LocalBlobStore } from '../blob-store';
import { getAuth } from '../get-auth';
import { isSha256 } from '../is-sha256';
import { requireDb } from '../procedure';
import { resolveBlobStore } from '../s3-blob-store';

/**
 * Same-origin wallpaper image: GET /api/wallpaper/<sha256>.
 * Session required; the digest is the capability (256-bit,
 * content-addressed, catalogue-checked) and bytes come from the blob
 * store, which re-verifies the digest on read. Responses are private
 * and immutable — the URL names the exact bytes.
 */
export async function handleWallpaperRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/wallpaper\/([0-9a-f]{64})$/);
  if (!match || request.method !== 'GET') return null;
  const sha256 = match[1] ?? '';
  if (!isSha256(sha256)) return Response.json({ error: 'not found' }, { status: 404 });
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [row] = await db.select().from(blobs).where(eq(blobs.sha256, sha256)).limit(1);
  if (!row || !(row.contentType ?? '').startsWith('image/')) {
    return Response.json({ error: 'not found' }, { status: 404 });
  }
  let bytes: Uint8Array;
  try {
    bytes = await resolveBlobStore().get(sha256);
  } catch {
    return Response.json({ error: 'missing' }, { status: 404 });
  }
  return new Response(bytes as BodyInit, {
    headers: {
      'content-type': row.contentType ?? 'image/webp',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
