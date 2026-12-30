import type { HlsMaster, HlsMediaRendition, HlsVariant } from './video-network';
import { parseAttributes } from './video-network-parse-attributes';
import { resolveUri } from './video-network-resolve-uri';

/** Parse an HLS master or media playlist (variant/ladder introspection). */
export function parseHlsPlaylist(text: string, baseUrl: string): HlsMaster {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const variants: HlsVariant[] = [];
  const media: HlsMediaRendition[] = [];
  let targetDurationSec: number | null = null;
  let segmentCount = 0;
  let hasEndList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const attrs = parseAttributes(line);
      const uri = lines.slice(i + 1).find((l) => l && !l.startsWith('#')) ?? '';
      const resolution = /(\d+)x(\d+)/.exec(attrs.RESOLUTION ?? '');
      variants.push({
        uri: resolveUri(uri, baseUrl),
        bandwidth: attrs.BANDWIDTH ? Number(attrs.BANDWIDTH) : null,
        averageBandwidth: attrs['AVERAGE-BANDWIDTH'] ? Number(attrs['AVERAGE-BANDWIDTH']) : null,
        width: resolution ? Number(resolution[1]) : null,
        height: resolution ? Number(resolution[2]) : null,
        codecs: attrs.CODECS ?? null,
        frameRate: attrs['FRAME-RATE'] ? Number(attrs['FRAME-RATE']) : null,
        audioGroup: attrs.AUDIO ?? null,
        subtitlesGroup: attrs.SUBTITLES ?? null,
      });
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttributes(line);
      media.push({
        type: attrs.TYPE ?? '',
        groupId: attrs['GROUP-ID'] ?? '',
        name: attrs.NAME ?? '',
        language: attrs.LANGUAGE ?? null,
        uri: attrs.URI ? resolveUri(attrs.URI, baseUrl) : null,
        isDefault: attrs.DEFAULT === 'YES',
      });
    } else if (line.startsWith('#EXT-X-TARGETDURATION:')) {
      targetDurationSec = Number(line.split(':')[1]) || null;
    } else if (line.startsWith('#EXTINF:')) {
      segmentCount++;
    } else if (line === '#EXT-X-ENDLIST') {
      hasEndList = true;
    }
  }
  return {
    isMaster: variants.length > 0,
    isLive: !hasEndList,
    variants: variants.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0)),
    media,
    targetDurationSec,
    segmentCount,
  };
}
