import path from 'node:path';
import { relayWindowSegments } from '@dockflow/client/lib/relay-window-segments';
import { sanitizeHeaders } from './sanitize-headers';
import { FFMPEG } from './video-network';

/** ffmpeg argv for one relay, every input scheme → live HLS. Pure for smoke. */
export function buildRelayArgs(options: {
  url: string;
  kind: string;
  headers: Record<string, string>;
  copyCodecs: boolean;
  hasVideo: boolean;
  live: boolean;
  outDir: string;
  /** Advanced-open proxy (slice 15); http(s) inputs only. */
  proxyUrl?: string | null;
  /** Network cache setting (slice 15) sizing the live HLS window. */
  cacheMs?: number | undefined;
}): string[] {
  const args = [FFMPEG, '-hide_banner', '-loglevel', 'warning', '-nostdin'];
  if (options.kind === 'rtsp') args.push('-rtsp_transport', 'tcp', '-timeout', '10000000');
  if (options.url.startsWith('http')) {
    args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    const headerLines = Object.entries(sanitizeHeaders(options.headers))
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');
    if (headerLines) args.push('-headers', `${headerLines}\r\n`);
    if (options.proxyUrl) args.push('-http_proxy', options.proxyUrl);
  }
  args.push('-i', options.url);
  if (options.hasVideo) args.push('-map', '0:v:0?');
  args.push('-map', '0:a:0?');
  if (options.copyCodecs) {
    args.push('-c', 'copy');
  } else {
    if (options.hasVideo)
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
    args.push('-c:a', 'aac', '-b:a', '160k', '-ac', '2');
  }
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    options.live ? String(relayWindowSegments(options.cacheMs ?? 1000)) : '0',
    '-hls_flags',
    options.live ? 'delete_segments+append_list' : 'append_list',
    '-hls_segment_filename',
    path.join(options.outDir, 'seg%05d.ts'),
    path.join(options.outDir, 'index.m3u8'),
  );
  return args;
}
