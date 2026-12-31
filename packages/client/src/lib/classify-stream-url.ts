import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import {
  MEDIA_EXTENSIONS,
  RELAY_SCHEMES,
  type StreamClassification,
  UNSUPPORTED_SCHEMES,
} from './video-network';
import { direct } from './video-network-direct';

/** Classify a stream/feed URL for routing: direct, relay, feed, or honest no. */
export function classifyStreamUrl(raw: string): StreamClassification {
  const input = raw.trim();
  let url: URL;
  try {
    url = new URL(input);
  } catch (error) {
    ignoreCaughtError(
      'classify stream url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return {
      kind: 'unknown',
      scheme: '',
      directPlayable: false,
      needsRelay: false,
      liveHint: false,
      label: 'Not a URL',
      reason: 'That does not parse as a URL. Paste a full stream URL including its scheme.',
    };
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase();
  const path = url.pathname.toLowerCase();

  const unsupported = UNSUPPORTED_SCHEMES[scheme];
  if (unsupported) {
    return {
      kind: 'unsupported',
      scheme,
      directPlayable: false,
      needsRelay: false,
      liveHint: false,
      label: `${scheme.toUpperCase()} (unsupported)`,
      reason: unsupported,
    };
  }
  const relayKind = RELAY_SCHEMES[scheme];
  if (relayKind) {
    return {
      kind: relayKind,
      scheme,
      directPlayable: false,
      needsRelay: true,
      liveHint: relayKind !== 'ftp',
      label: `${scheme.toUpperCase()} stream (server relay)`,
      reason: null,
    };
  }
  if (scheme === 'http' || scheme === 'https' || scheme === 'webdav' || scheme === 'webdavs') {
    const webdav = scheme.startsWith('webdav');
    if (/\.m3u8(\?|#|$)/.test(path + url.search)) return direct('hls', scheme, 'HLS stream', true);
    if (/\.mpd(\?|#|$)/.test(path + url.search)) return direct('dash', scheme, 'DASH stream', true);
    if (/\.(rss|xml|atom)(\?|#|$)/.test(path) || /\/feed\/?$/.test(path))
      return {
        kind: 'podcast',
        scheme,
        directPlayable: false,
        needsRelay: false,
        liveHint: false,
        label: 'Podcast / RSS feed',
        reason: null,
      };
    if (/\.(pls|m3u)(\?|#|$)/.test(path))
      return {
        kind: 'radio',
        scheme,
        directPlayable: false,
        needsRelay: true,
        liveHint: true,
        label: 'Radio playlist (PLS/M3U)',
        reason: null,
      };
    if (MEDIA_EXTENSIONS.test(path))
      return webdav
        ? {
            kind: 'webdav',
            scheme,
            directPlayable: false,
            needsRelay: true,
            liveHint: false,
            label: 'WebDAV media (server relay)',
            reason: null,
          }
        : direct('progressive', scheme, 'Progressive HTTP media', false);
    // Extensionless http(s): could be a manifest, feed, or Icecast mount.
    // The server probe decides from content-type/body; default to relay-
    // capable progressive so radio mounts still play.
    return {
      kind: 'progressive',
      scheme,
      directPlayable: true,
      needsRelay: false,
      liveHint: true,
      label: 'HTTP stream (probe decides)',
      reason: null,
    };
  }
  return {
    kind: 'unknown',
    scheme,
    directPlayable: false,
    needsRelay: false,
    liveHint: false,
    label: `${scheme}:// (unknown)`,
    reason: `No access module for the ${scheme}:// scheme. Supported: http(s) HLS/DASH/progressive, rtsp, rtmp(s), srt, rtp/udp/tcp, ftp(s)/sftp, webdav.`,
  };
}
