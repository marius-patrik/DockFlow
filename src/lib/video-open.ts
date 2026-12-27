/** Pure open/source helpers (Video slice 8, parity §1): pasted/dropped
 * text classification, playlist-file parsing, recent-media list,
 * queue operations, open-with options. Server + client share these;
 * the server still probes every byte before playback. */

export const VIDEO_FILE_EXTENSIONS = [
  '.mkv',
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.avi',
  '.ts',
  '.m2ts',
  '.mts',
  '.wmv',
  '.flv',
  '.f4v',
  '.mpg',
  '.mpeg',
  '.ogv',
  '.ogg',
  '.3gp',
  '.3g2',
  '.vob',
  '.iso',
  '.mxf',
  '.dv',
  '.gif',
  '.webp',
  '.apng',
  '.m3u8',
] as const;

export const PLAYLIST_EXTENSIONS = [
  '.m3u',
  '.m3u8',
  '.pls',
  '.xspf',
  '.asx',
  '.wpl',
  '.cue',
] as const;

export function isVideoFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return VIDEO_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isPlaylistFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return PLAYLIST_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export type PastedSource =
  | { kind: 'url'; url: string }
  | { kind: 'magnet'; url: string; status: string }
  | { kind: 'playlist-url'; url: string }
  | { kind: 'path'; path: string }
  | { kind: 'unknown'; text: string };

/** Classify clipboard/drop text: stream URL, playlist URL, magnet
 * (status stated, never silently swallowed), workspace path. */
export function classifyPastedSource(raw: string): PastedSource {
  const text = raw.trim();
  if (!text) return { kind: 'unknown', text };
  if (/^magnet:\?/i.test(text))
    return {
      kind: 'magnet',
      url: text,
      status:
        'Magnet/torrent streaming is not supported: Dockflow plays files and network streams. Download the media first, then open the file.',
    };
  if (/^(https?|rtsp|rtsps|rtmp|rtmps|srt|udp|rtp|ftp|ftps):\/\//i.test(text)) {
    const clean = text.split(/\s+/)[0] ?? text;
    if (/\.(m3u|pls|xspf|asx|wpl)(\?|#|$)/i.test(clean))
      return { kind: 'playlist-url', url: clean };
    return { kind: 'url', url: clean };
  }
  if (/^[\w.-]+\.[a-z]{2,}([/?#]\S*)?$/i.test(text) && !isVideoFileName(text))
    return { kind: 'url', url: `https://${text}` };
  if (isVideoFileName(text) || isPlaylistFileName(text) || text.includes('/'))
    return { kind: 'path', path: text };
  return { kind: 'unknown', text };
}

export interface PlaylistEntry {
  target: string;
  title: string | null;
}

function decodeXml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** Parse M3U/PLS/XSPF/ASX/WPL/CUE playlist text into ordered entries.
 * Relative targets stay relative; the server resolves them against
 * the playlist location. */
export function parsePlaylistText(name: string, text: string): PlaylistEntry[] {
  const lower = name.toLowerCase();
  const entries: PlaylistEntry[] = [];
  if (lower.endsWith('.pls')) {
    const files = new Map<number, string>();
    const titles = new Map<number, string>();
    for (const line of text.split(/\r?\n/)) {
      const file = line.match(/^File(\d+)=(.+)$/i);
      const title = line.match(/^Title(\d+)=(.+)$/i);
      if (file) files.set(Number(file[1]), (file[2] ?? '').trim());
      if (title) titles.set(Number(title[1]), (title[2] ?? '').trim());
    }
    for (const index of [...files.keys()].sort((a, b) => a - b))
      entries.push({ target: files.get(index) ?? '', title: titles.get(index) ?? null });
    return entries.filter((entry) => entry.target);
  }
  if (lower.endsWith('.xspf') || lower.endsWith('.asx') || lower.endsWith('.wpl')) {
    const trackBlocks = text.split(/<track[\s>]/i).slice(1);
    if (trackBlocks.length > 0) {
      for (const block of trackBlocks) {
        const location =
          block.match(/<location>([^<]+)<\/location>/i)?.[1] ??
          block.match(/<ref\s+href="([^"]+)"/i)?.[1] ??
          block.match(/<media\s+src="([^"]+)"/i)?.[1];
        if (!location) continue;
        const title = block.match(/<title>([^<]+)<\/title>/i)?.[1];
        entries.push({
          target: decodeXml(location.trim()),
          title: title ? decodeXml(title.trim()) : null,
        });
      }
      return entries;
    }
    for (const match of text.matchAll(/(?:href|src)="([^"]+)"/gi))
      entries.push({ target: decodeXml(match[1] ?? ''), title: null });
    return entries.filter((entry) => entry.target);
  }
  if (lower.endsWith('.cue')) {
    for (const line of text.split(/\r?\n/)) {
      const file = line.match(/^\s*FILE\s+"([^"]+)"/i) ?? line.match(/^\s*FILE\s+(\S+)/i);
      if (file) entries.push({ target: file[1] ?? '', title: null });
    }
    return entries.filter((entry) => entry.target);
  }
  // M3U / M3U8 (also the fallback for unknown playlist text).
  let pendingTitle: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.indexOf(',');
      pendingTitle = comma >= 0 ? line.slice(comma + 1).trim() || null : null;
    } else if (!line.startsWith('#')) {
      entries.push({ target: line, title: pendingTitle });
      pendingTitle = null;
    }
  }
  return entries;
}

export interface RecentMedia {
  target: string;
  kind: 'file' | 'url';
  title: string;
  pinned: boolean;
  lastOpenedAt: number;
}

export const RECENT_CAP = 50;

/** Add/reopen a recent entry: deduped by target, pinned entries keep
 * their pin and sort first, list capped (pinned never evicted). */
export function addRecentMedia(
  list: RecentMedia[],
  entry: Omit<RecentMedia, 'pinned'> & { pinned?: boolean },
): RecentMedia[] {
  const prior = list.find((item) => item.target === entry.target);
  const merged: RecentMedia = {
    ...entry,
    pinned: entry.pinned ?? prior?.pinned ?? false,
  };
  const rest = list.filter((item) => item.target !== entry.target);
  const sorted = [merged, ...rest].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastOpenedAt - a.lastOpenedAt,
  );
  const pinned = sorted.filter((item) => item.pinned);
  const unpinned = sorted.filter((item) => !item.pinned);
  return [...pinned, ...unpinned.slice(0, Math.max(0, RECENT_CAP - pinned.length))];
}

export function searchRecentMedia(list: RecentMedia[], query: string): RecentMedia[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return list;
  return list.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) || item.target.toLowerCase().includes(needle),
  );
}

export interface QueueItem {
  target: string;
  kind: 'file' | 'url';
  title: string;
  durationSec?: number | null;
  artist?: string | null;
  album?: string | null;
  track?: number | null;
  rating?: number;
  watched?: boolean;
}

/** Enqueue without duplicating the currently queued target order. */
export function enqueueItems(queue: QueueItem[], items: QueueItem[]): QueueItem[] {
  const seen = new Set(queue.map((item) => item.target));
  return [...queue, ...items.filter((item) => !seen.has(item.target))];
}

export function nextQueueIndex(
  queue: QueueItem[],
  current: number,
  loop: 'off' | 'one' | 'all',
): number | null {
  if (queue.length === 0) return null;
  if (loop === 'one') return current >= 0 && current < queue.length ? current : 0;
  if (current + 1 < queue.length) return current + 1;
  return loop === 'all' ? 0 : null;
}

export function previousQueueIndex(queue: QueueItem[], current: number): number | null {
  if (queue.length === 0) return null;
  return current > 0 ? current - 1 : 0;
}

/** Parse "90", "1:30", "1:02:03", "1h30m", "90s" into seconds. */
export function parseTimeSpec(spec: string): number | null {
  const text = spec.trim().toLowerCase();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  const colon = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]?\d(?:\.\d+)?)$/);
  if (colon) return Number(colon[1] ?? 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  const units = text.match(
    /^(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+(?:\.\d+)?)m)?\s*(?:(\d+(?:\.\d+)?)s)?$/,
  );
  if (units && (units[1] || units[2] || units[3]))
    return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
  return null;
}

export interface OpenWithOptions {
  startSec: number | null;
  endSec: number | null;
  rate: number;
  subtitlePath: string | null;
  playAndPause: boolean;
}

export function normalizeOpenWithOptions(input: Partial<OpenWithOptions>): OpenWithOptions {
  const startSec =
    input.startSec !== null && input.startSec !== undefined && input.startSec > 0
      ? input.startSec
      : null;
  let endSec =
    input.endSec !== null && input.endSec !== undefined && input.endSec > 0 ? input.endSec : null;
  if (endSec !== null && startSec !== null && endSec <= startSec) endSec = null;
  const rate = Math.min(4, Math.max(0.25, input.rate ?? 1));
  return {
    startSec,
    endSec,
    rate: Number.isFinite(rate) ? rate : 1,
    subtitlePath: input.subtitlePath?.trim() ? input.subtitlePath.trim() : null,
    playAndPause: input.playAndPause ?? false,
  };
}

/** Honest source-health classification from probe facts. */
export function classifySourceHealth(input: {
  sizeBytes: number;
  probeOk: boolean;
  streamCount: number;
  encrypted: boolean;
}): { state: 'ok' | 'zero-byte' | 'corrupt' | 'encrypted' | 'no-streams'; message: string } {
  if (input.sizeBytes === 0)
    return {
      state: 'zero-byte',
      message: 'This file is empty (0 bytes) — there is nothing to play.',
    };
  if (input.encrypted)
    return {
      state: 'encrypted',
      message: 'This container is encrypted/password-protected; Dockflow cannot decrypt it.',
    };
  if (!input.probeOk)
    return {
      state: 'corrupt',
      message: 'ffprobe could not read this file — it is corrupt or not a media file.',
    };
  if (input.streamCount === 0)
    return { state: 'no-streams', message: 'No audio or video streams were found in this file.' };
  return { state: 'ok', message: 'Playable.' };
}

/** Convert SRT subtitle text to WebVTT (external subtitle file). */
export function srtToVtt(text: string): string {
  const body = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return body.startsWith('WEBVTT') ? body : `WEBVTT\n\n${body}`;
}
