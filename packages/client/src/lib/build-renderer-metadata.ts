import { escapeXml } from './escape-xml';
import { formatRelTime } from './format-rel-time';
import type { RendererMediaMetadata } from './video-cast';

/** DIDL-Lite metadata block SetAVTransportURI carries beside the URL. */
export function buildRendererMetadata(url: string, meta: RendererMediaMetadata): string {
  const resAttrs = [
    `protocolInfo="http-get:*:${escapeXml(meta.mimeType)}:*"`,
    meta.durationSec !== null ? `duration="${formatRelTime(meta.durationSec)}"` : '',
    meta.sizeBytes !== null ? `size="${meta.sizeBytes}"` : '',
    meta.width && meta.height ? `resolution="${meta.width}x${meta.height}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">' +
    `<item id="0" parentID="-1" restricted="1"><dc:title>${escapeXml(meta.title)}</dc:title>` +
    '<upnp:class>object.item.videoItem</upnp:class>' +
    `<res ${resAttrs}>${escapeXml(url)}</res></item></DIDL-Lite>`
  );
}
