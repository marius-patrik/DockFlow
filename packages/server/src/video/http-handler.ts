/** Plain-HTTP video streaming surface (split from ../video.ts). */
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { resolveRangeRequest } from '@dockflow/client/lib/resolve-range-request';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { getAuth } from '../get-auth';
import { handleNetworkRequest } from '../handle-network-request';
import { hasHostAccess } from '../has-host-access';
import { handleDlnaRequest } from '../video-cast';
import { handleSoutRequest } from '../video-convert';
import { handleCaptureRequest } from '../video-disc';
import { handleRemoteRequest } from '../video-extensions';
import { ensureSegments } from './segments';
import { CACHE_DIR, FFMPEG, run, sessions } from './session-store';

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.m4s': 'video/iso.segment',
  '.vtt': 'text/vtt',
  '.ass': 'text/x-ssa',
};

/** Plain-HTTP streaming surface: Range direct play, HLS segments, subs. */
export async function handleVideoRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/')) return null;
  const dlna = await handleDlnaRequest(request);
  if (dlna) return dlna;
  const remote = await handleRemoteRequest(request);
  if (remote) return remote;
  const sout = await handleSoutRequest(request);
  if (sout) return sout;
  const network = await handleNetworkRequest(request);
  if (network) return network;
  const capture = await handleCaptureRequest(request);
  if (capture) return capture;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id))) {
    return Response.json({ error: 'host access required' }, { status: 403 });
  }
  const parts = url.pathname.split('/').filter(Boolean); // api, video, kind, id, file?
  const kind = parts[2];
  const video = parts[3] ? sessions.get(parts[3]) : undefined;
  if (!video || video.userId !== session.user.id) {
    return Response.json({ error: 'unknown session' }, { status: 404 });
  }

  if (kind === 'stream') {
    const file = Bun.file(video.absPath);
    const type = MIME[path.extname(video.absPath).toLowerCase()] ?? 'application/octet-stream';
    let mtimeMs = 0;
    try {
      mtimeMs = (await stat(video.absPath)).mtimeMs;
    } catch (error) {
      ignoreCaughtError(
        'handle video request in http handler',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      mtimeMs = 0;
    }
    const resolved = resolveRangeRequest({
      sizeBytes: file.size,
      mtimeMs,
      range: request.headers.get('range'),
      ifRange: request.headers.get('if-range'),
      ifNoneMatch: request.headers.get('if-none-match'),
    });
    const validators = {
      etag: resolved.etag,
      'last-modified': new Date(mtimeMs).toUTCString(),
      'accept-ranges': 'bytes',
    };
    if (resolved.status === 304) return new Response(null, { status: 304, headers: validators });
    if (resolved.status === 416) {
      return new Response(null, {
        status: 416,
        headers: { ...validators, 'content-range': `bytes */${file.size}` },
      });
    }
    if (resolved.status === 200) {
      return new Response(file, { headers: { ...validators, 'content-type': type } });
    }
    return new Response(file.slice(resolved.start, resolved.end + 1), {
      status: 206,
      headers: {
        ...validators,
        'content-type': type,
        'content-range': `bytes ${resolved.start}-${resolved.end}/${file.size}`,
        'content-length': String(resolved.end - resolved.start + 1),
      },
    });
  }

  if (kind === 'snapshot' || kind === 'storyboard') {
    const name = parts[4] ?? '';
    if (
      !/^(snap-\d+(-[0-9a-f]{8})?\.(jpg|png)|scene-[0-9a-f]{8}-\d{3}\.(jpg|png)|sb\d{3}\.jpg)$/.test(
        name,
      )
    )
      return Response.json({ error: 'bad image name' }, { status: 400 });
    const file = Bun.file(
      path.join(CACHE_DIR, video.cacheKey, kind === 'snapshot' ? 'snapshots' : 'storyboard', name),
    );
    if (!(await file.exists())) return Response.json({ error: 'image not ready' }, { status: 404 });
    return new Response(file, {
      headers: {
        'content-type': name.endsWith('.png') ? 'image/png' : 'image/jpeg',
        'cache-control': 'private, max-age=3600',
      },
    });
  }

  if (kind === 'hls') {
    const rel = parts.slice(4).join('/') || 'index.m3u8';
    if (
      !/^(master\.m3u8|index\.m3u8|init\.mp4|seg\d{5}\.m4s|v\d+\/(index\.m3u8|init\.mp4|seg\d{5}\.m4s))$/.test(
        rel,
      )
    ) {
      return Response.json({ error: 'bad segment name' }, { status: 400 });
    }
    const name = rel;
    const outDir = await ensureSegments(video);
    const file = Bun.file(path.join(outDir, rel));
    if (!(await file.exists()))
      return Response.json({ error: 'segment not ready' }, { status: 404 });
    return new Response(file, {
      headers: {
        'content-type': MIME[path.extname(name)] ?? 'application/octet-stream',
        'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=3600',
      },
    });
  }

  if (kind === 'sub') {
    const match = /^(\d+)\.(vtt|ass)$/.exec(parts[4] ?? '');
    if (!match) return Response.json({ error: 'bad subtitle name' }, { status: 400 });
    const streamIndex = Number(match[1]);
    const format = match[2] as 'vtt' | 'ass';
    const cacheFile = path.join(CACHE_DIR, video.cacheKey, `sub-${streamIndex}.${format}`);
    await mkdir(path.dirname(cacheFile), { recursive: true });
    if (!(await Bun.file(cacheFile).exists())) {
      const codec = format === 'vtt' ? 'webvtt' : 'ass';
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          video.absPath,
          '-map',
          `0:${streamIndex}`,
          '-c:s',
          codec,
          cacheFile,
        ],
        120_000,
      );
      if (result.code !== 0) {
        return Response.json(
          { error: `subtitle conversion failed: ${result.stderr.slice(0, 300)}` },
          { status: 422 },
        );
      }
    }
    return new Response(Bun.file(cacheFile), {
      headers: { 'content-type': MIME[`.${format}`] ?? 'application/octet-stream' },
    });
  }

  if (kind === 'font') {
    // Embedded subtitle font attachment (MKV) for the ASS renderer.
    const streamIndex = Number(parts[4]);
    const stream = video.probe.streams.find(
      (s) => s.index === streamIndex && s.kind === 'attachment',
    );
    if (!stream) return Response.json({ error: 'bad font name' }, { status: 400 });
    const cacheFile = path.join(CACHE_DIR, video.cacheKey, `font-${streamIndex}`);
    await mkdir(path.dirname(cacheFile), { recursive: true });
    if (!(await Bun.file(cacheFile).exists())) {
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          `-dump_attachment:${streamIndex}`,
          cacheFile,
          '-i',
          video.absPath,
          '-t',
          '0',
          '-f',
          'null',
          '-',
        ],
        120_000,
      );
      if (!(await Bun.file(cacheFile).exists()))
        return Response.json(
          { error: `font extraction failed: ${result.stderr.slice(0, 300)}` },
          { status: 422 },
        );
    }
    return new Response(Bun.file(cacheFile), {
      headers: { 'content-type': 'font/ttf', 'cache-control': 'private, max-age=3600' },
    });
  }

  return Response.json({ error: 'not found' }, { status: 404 });
}
