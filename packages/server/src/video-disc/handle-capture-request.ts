import path from 'node:path';
import { getAuth } from '../get-auth';
import { hasHostAccess } from '../has-host-access';
import { CAPTURE_DIR } from './disc-source-types';
import { captures } from './video-disc-procedures';

export async function handleCaptureRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/capture/')) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id)))
    return Response.json({ error: 'host access required' }, { status: 403 });
  const parts = url.pathname.split('/').filter(Boolean);
  const capture = parts[3] ? captures.get(parts[3]) : undefined;
  if (!capture || capture.userId !== session.user.id)
    return Response.json({ error: 'unknown capture' }, { status: 404 });
  const name = parts[4] ?? 'index.m3u8';
  if (!/^(index\.m3u8|seg\d{5}\.ts)$/.test(name))
    return Response.json({ error: 'bad segment name' }, { status: 400 });
  const file = Bun.file(path.join(CAPTURE_DIR, capture.id, name));
  if (!(await file.exists())) return Response.json({ error: 'segment not ready' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
      'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=60',
    },
  });
}
