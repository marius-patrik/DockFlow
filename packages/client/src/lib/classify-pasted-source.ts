import { isPlaylistFileName } from './is-playlist-file-name';
import { isVideoFileName } from './is-video-file-name';
import type { PastedSource } from './video-open';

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
