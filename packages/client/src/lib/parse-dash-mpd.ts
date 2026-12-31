import { parseIsoDuration } from './parse-iso-duration';
import type { DashManifest, DashRepresentation } from './video-network';
import { xmlAttr } from './video-network-xml-attr';

/** Parse a DASH MPD: live/static, duration, representation ladder. */
export function parseDashMpd(text: string): DashManifest {
  const mpdTag = /<MPD\b[^>]*>/.exec(text)?.[0] ?? '';
  const representations: DashRepresentation[] = [];
  const setPattern = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/g;
  for (const set of text.matchAll(setPattern)) {
    const setAttrs = set[1] as string;
    const repPattern = /<Representation\b([^>]*?)\/?>/g;
    for (const rep of (set[2] as string).matchAll(repPattern)) {
      const attrs = rep[1] as string;
      representations.push({
        id: xmlAttr(attrs, 'id') ?? '',
        bandwidth: xmlAttr(attrs, 'bandwidth') ? Number(xmlAttr(attrs, 'bandwidth')) : null,
        width: xmlAttr(attrs, 'width') ? Number(xmlAttr(attrs, 'width')) : null,
        height: xmlAttr(attrs, 'height') ? Number(xmlAttr(attrs, 'height')) : null,
        codecs: xmlAttr(attrs, 'codecs') ?? xmlAttr(setAttrs, 'codecs'),
        mimeType: xmlAttr(attrs, 'mimeType') ?? xmlAttr(setAttrs, 'mimeType'),
      });
    }
  }
  return {
    isLive: xmlAttr(mpdTag, 'type') === 'dynamic',
    durationSec: parseIsoDuration(xmlAttr(mpdTag, 'mediaPresentationDuration')),
    representations: representations.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0)),
  };
}
