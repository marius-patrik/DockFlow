import { and, eq } from 'drizzle-orm';
import { musicTracks } from '../../db/schema';
import { auth } from '../auth';
import { isOfflineQuality, transcodeCacheFile } from '../music-offline';
import { requireDb } from '../procedure';

/** Range streaming for server-resident tracks: GET /api/music/stream/:id */
export async function handleMusicStream(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/stream\/(\d+)$/);
  if (!match) return null;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [track] = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.id, Number(match[1])), eq(musicTracks.userId, session.user.id)))
    .limit(1);
  if (!track?.location || track.residency !== 'server') {
    return Response.json({ error: 'not server-resident' }, { status: 404 });
  }
  // Slice 19: ?quality=high|normal|low serves a cached AAC transcode
  // (rendered once into data/music/transcode-cache/); originals untouched.
  const quality = url.searchParams.get('quality');
  const file =
    quality && quality !== 'original' && isOfflineQuality(quality)
      ? Bun.file(await transcodeCacheFile(track.location, quality))
      : Bun.file(track.location);
  if (!(await file.exists())) return Response.json({ error: 'missing' }, { status: 404 });
  const range = request.headers.get('range');
  const rangeMatch = range?.match(/bytes=(\d+)-(\d*)/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = rangeMatch[2] ? Number(rangeMatch[2]) : file.size - 1;
    return new Response(file.slice(start, end + 1), {
      status: 206,
      headers: {
        'content-range': `bytes ${start}-${end}/${file.size}`,
        'accept-ranges': 'bytes',
        'content-type': file.type || 'audio/mpeg',
      },
    });
  }
  return new Response(file, {
    headers: { 'accept-ranges': 'bytes', 'content-type': file.type || 'audio/mpeg' },
  });
}
