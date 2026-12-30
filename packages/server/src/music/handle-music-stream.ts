import { musicTracks } from '@dockflow/client/db/schema';
import { classifyAudioFormat } from '@dockflow/client/lib/classify-audio-format';
import { transcodeProfile } from '@dockflow/client/lib/transcode-profile';
import { and, eq } from 'drizzle-orm';
import { getAuth } from '../get-auth';
import { transcodeProfileFile } from '../music-formats';
import { isOfflineQuality, transcodeCacheFile } from '../music-offline';
import { requireDb } from '../require-db';

/** Range streaming for server-resident tracks: GET /api/music/stream/:id */
export async function handleMusicStream(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/stream\/(\d+)$/);
  if (!match) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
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
  // Slice 28: ?profile=opus-192|aac-128|mp3-320|original serves a
  // cached profile transcode; &download=1 attaches a filename.
  const profileId = url.searchParams.get('profile');
  // Non-native formats (WMA/APE/DSD/ALAC/…) always play through a
  // server transcode; render/status formats refuse plainly.
  const storedFormat = classifyAudioFormat({
    format: track.format,
    fileName: track.location,
  });
  if (!profileId && !quality && storedFormat && storedFormat.route !== 'native') {
    if (storedFormat.route !== 'transcode') {
      return Response.json(
        { error: `${storedFormat.label} playback is not available yet: ${storedFormat.note}` },
        { status: 415 },
      );
    }
  }
  const profile = profileId
    ? transcodeProfile(profileId)
    : !quality && storedFormat?.route === 'transcode'
      ? transcodeProfile('opus-256')
      : null;
  const file = profile
    ? Bun.file(await transcodeProfileFile(track.location, profile.id))
    : isOfflineQuality(quality) && quality !== 'original'
      ? Bun.file(await transcodeCacheFile(track.location, quality))
      : Bun.file(track.location);
  const downloadName =
    url.searchParams.get('download') === '1'
      ? `${track.artist ? `${track.artist} - ` : ''}${track.title}.${
          profile && profile.extension
            ? profile.extension
            : (track.location.split('.').pop() ?? 'audio')
        }`.replace(/[\\/:*?"<>|]/g, '_')
      : null;
  const disposition: Record<string, string> = downloadName
    ? { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}` }
    : {};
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
        'content-type': profile?.mime || file.type || 'audio/mpeg',
        ...disposition,
      },
    });
  }
  return new Response(file, {
    headers: {
      'accept-ranges': 'bytes',
      'content-type': profile?.mime || file.type || 'audio/mpeg',
      ...disposition,
    },
  });
}
