import { musicTracks } from '@dockflow/client/db/schema';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import { and, eq } from 'drizzle-orm';
import { getAuth } from '../auth';
import { requireDb } from '../procedure';
import { artworkObjectPath } from './artwork-store';

/**
 * Same-origin artwork for server-stored images:
 * GET /api/music/artwork/:trackId (front cover) and
 * GET /api/music/artwork/:trackId/artist (artist image).
 * Session + ownership checked; the object name never leaves the server.
 */
export async function handleMusicArtwork(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/artwork\/(\d+)(\/artist)?$/);
  if (!match) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [track] = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.id, Number(match[1])), eq(musicTracks.userId, session.user.id)))
    .limit(1);
  if (!track) return Response.json({ error: 'not found' }, { status: 404 });
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  const object = match[2] ? extended.artistImageObject : extended.artworkObject;
  const filePath = object ? artworkObjectPath(object) : null;
  if (!filePath) return Response.json({ error: 'no artwork' }, { status: 404 });
  const file = Bun.file(filePath);
  if (!(await file.exists())) return Response.json({ error: 'missing' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': file.type || 'image/jpeg',
      'cache-control': 'private, max-age=86400',
    },
  });
}
